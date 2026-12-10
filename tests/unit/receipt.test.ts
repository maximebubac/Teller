import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createReceiptExtractor, type ReceiptOutput } from "@/lib/ai/receipt-extraction";
import { openDb, type Db } from "@/lib/db/client";
import { listPriceRows, setPriceCorrection } from "@/lib/db/prices-repo";
import { resolvePrices } from "@/lib/prices/price-book";
import { learnFromReceipt, ReceiptError, receiptDate, storeFromReceiptName } from "@/lib/prices/receipt-service";

const dirs: string[] = [];
async function freshDb(): Promise<Db> {
  const dir = mkdtempSync(join(tmpdir(), "teller-bon-"));
  dirs.push(dir);
  return openDb(`file:${join(dir, "t.db")}`);
}
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const NOW = new Date(2026, 11, 9, 18);

const line = (o: Partial<ReceiptOutput["items"][number]> & { name: string; unitPriceCents: number }) => ({
  brand: null,
  count: 1,
  quantity: 1,
  unit: "stk" as const,
  quantityKnown: false,
  category: "sonstiges" as const,
  discounted: false,
  ...o,
});

const BON: ReceiptOutput = {
  isReceipt: true,
  storeName: "EDEKA Niedenstein",
  date: "2026-12-08",
  items: [
    line({ name: "Spaghetti", unitPriceCents: 139, quantity: 500, unit: "g", quantityKnown: true, category: "trockenware" }),
    line({ name: "Hähnchen-Brustfilet", unitPriceCents: 499, quantity: 400, unit: "g", quantityKnown: true, category: "fleisch-fisch" }),
    line({ name: "Butter", unitPriceCents: 199, quantity: 250, unit: "g", quantityKnown: true, category: "kuehlregal", discounted: true }),
    line({ name: "Rasierschaum", unitPriceCents: 299, category: "drogerie" }),
    // 10 € für Spaghetti: falsch gelesen
    line({ name: "Spaghetti Vollkorn", unitPriceCents: 1000, quantity: 500, unit: "g", quantityKnown: true, category: "trockenware" }),
  ],
};

async function edekaPrice(db: Db, productId: string) {
  return resolvePrices(await listPriceRows(db)).get(productId)?.get("edeka");
}

describe("Kassenbon auswerten", () => {
  let db: Db;
  beforeEach(async () => {
    db = await freshDb();
  });

  it("übernimmt sichere Normalpreise, rechnet auf die Katalogpackung um und lässt Rabatte aus", async () => {
    const before = await edekaPrice(db, "spaghetti");
    const result = await learnFromReceipt(db, "edeka", BON, { now: NOW });

    expect(result.date).toBe("2026-12-08");
    expect(result.discounted).toBe(1);
    expect(result.unmatched).toContain("Rasierschaum");
    const pasta = result.updated.find((u) => u.productId === "spaghetti");
    expect(pasta).toMatchObject({ cents: 139, previousCents: before?.cents ?? null, packAssumed: false });

    const saved = await edekaPrice(db, "spaghetti");
    expect(saved).toMatchObject({ source: "kassenbon", cents: 139, observedAt: "2026-12-08", label: "Dein Kassenbon" });
    // Butter (rabattiert) bleibt beim bisherigen Wert
    expect((await edekaPrice(db, "butter"))?.source).not.toBe("kassenbon");
  });

  it("verwirft Preise, die viel zu stark vom bisherigen abweichen", async () => {
    const result = await learnFromReceipt(db, "edeka", { ...BON, items: [BON.items[4]] }, { now: NOW });
    expect(result.implausible).toEqual(["Spaghetti Vollkorn"]);
    expect(result.updated).toEqual([]);
  });

  it("die eigene Korrektur hat weiter Vorrang", async () => {
    await setPriceCorrection(db, "spaghetti", "edeka", 99, "2026-12-01");
    await learnFromReceipt(db, "edeka", BON, { now: NOW });
    expect(await edekaPrice(db, "spaghetti")).toMatchObject({ source: "korrektur", cents: 99 });
  });

  it("meldet einen Bon vom falschen Laden und Bilder ohne Bon", async () => {
    await expect(learnFromReceipt(db, "rewe", BON, { now: NOW })).rejects.toThrow("von Edeka, nicht von REWE");
    await expect(learnFromReceipt(db, "edeka", { ...BON, isReceipt: false, items: [] }, { now: NOW })).rejects.toBeInstanceOf(ReceiptError);
  });

  it("erkennt Ketten und prüft das Datum", () => {
    expect(storeFromReceiptName("Marktkauf Kassel")).toBe("edeka");
    expect(storeFromReceiptName("ALDI SÜD")).toBe("aldi");
    expect(storeFromReceiptName("Bäckerei Schmidt")).toBeNull();
    expect(receiptDate("2026-12-08", NOW)).toBe("2026-12-08");
    expect(receiptDate("2027-01-01", NOW)).toBe("2026-12-09");
    expect(receiptDate("2020-01-01", NOW)).toBe("2026-12-09");
    expect(receiptDate(null, NOW)).toBe("2026-12-09");
  });
});

describe("KI-Auswertung des Bons", () => {
  function streamingClient(text: string, capture: { body?: Record<string, unknown> }, stop = "end_turn") {
    const events = [
      { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "m", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 5, output_tokens: 0 } } },
      { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
      { type: "content_block_stop", index: 0 },
      { type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 20 } },
      { type: "message_stop" },
    ];
    const sse = events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join("");
    return new Anthropic({
      apiKey: "test-key",
      maxRetries: 0,
      fetch: (async (_url: RequestInfo | URL, init?: RequestInit) => {
        capture.body = JSON.parse(String(init?.body));
        return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
      }) as typeof fetch,
    });
  }

  const files = [{ kind: "image" as const, mediaType: "image/jpeg" as const, data: Buffer.from("jpg") }];

  it("schickt das Foto mit Structured Outputs und liest die Antwort", async () => {
    const capture: { body?: Record<string, unknown> } = {};
    const result = await createReceiptExtractor(streamingClient(JSON.stringify(BON), capture), "test-model")({ today: "2026-12-09", files });
    expect(result.items).toHaveLength(5);
    expect(capture.body).toMatchObject({ model: "test-model", stream: true, output_config: { effort: "medium", format: { type: "json_schema" } } });
    const content = (capture.body!.messages as { content: { type: string }[] }[])[0].content;
    expect(content.map((c) => c.type)).toEqual(["image", "text"]);
  });

  it("meldet Ablehnung und kaputte Antworten", async () => {
    await expect(createReceiptExtractor(streamingClient("", {}, "refusal"), "m")({ today: "2026-12-09", files })).rejects.toMatchObject({ code: "abgelehnt" });
    await expect(createReceiptExtractor(streamingClient("{}", {}), "m")({ today: "2026-12-09", files })).rejects.toMatchObject({ code: "ungueltig" });
  });
});
