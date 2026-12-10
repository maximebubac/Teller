import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createFlyerExtractor, type FlyerOutput } from "@/lib/ai/flyer-extraction";
import { createInitialState, parseStoredState, reducer } from "@/lib/app/state";
import { openDb, type Db } from "@/lib/db/client";
import { listFetchLog, listValidOffers } from "@/lib/db/offers-repo";
import { DEFAULT_PLAN } from "@/lib/mock/default-plan";
import { bookmarkletCode, importedWeeks, storeFromUrl, storesDueForImport } from "@/lib/offers/import-reminder";
import { flyerValidity, ImportError, saveImportedOffers } from "@/lib/offers/import-service";
import { MockProvider } from "@/lib/offers/mock-provider";
import { currentOffers, importStatuses, refreshOffers } from "@/lib/offers/service";

const dirs: string[] = [];
async function freshDb(): Promise<Db> {
  const dir = mkdtempSync(join(tmpdir(), "teller-import-"));
  dirs.push(dir);
  return openDb(`file:${join(dir, "t.db")}`);
}
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const NOW = new Date(2026, 11, 9, 10); // Mittwoch, 9.12.2026

const offer = (o: Partial<FlyerOutput["offers"][number]> & { name: string; priceCents: number }) => ({
  brand: null,
  oldPriceCents: null,
  quantity: 1,
  unit: "stk" as const,
  category: "sonstiges" as const,
  loyaltyOnly: false,
  ...o,
});

const FLYER: FlyerOutput = {
  isFlyer: true,
  validFrom: "2026-12-07",
  validTo: "2026-12-12",
  offers: [
    offer({ name: "Hähnchen-Brustfilet", priceCents: 599, oldPriceCents: 899, quantity: 1, unit: "kg", category: "fleisch-fisch" }),
    offer({ name: "Spaghetti", brand: "Barilla", priceCents: 129, oldPriceCents: 199, quantity: 500, unit: "g", category: "trockenware" }),
    offer({ name: "Gouda", priceCents: 149, quantity: 400, unit: "g", category: "kuehlregal", loyaltyOnly: true }),
    offer({ name: "Spülmittel", priceCents: 99, quantity: 500, unit: "ml", category: "haushalt" }),
    // Unplausibel: kein Preis
    offer({ name: "Kaputt", priceCents: 0 }),
  ],
};

describe("Gültigkeit eines übernommenen Prospekts", () => {
  it("übernimmt erkannte Daten", () => {
    expect(flyerValidity(FLYER, NOW)).toEqual({ from: "2026-12-07", to: "2026-12-12" });
  });
  it("nimmt ohne Angabe die laufende Woche bis Samstag", () => {
    expect(flyerValidity({ validFrom: null, validTo: null }, NOW)).toEqual({ from: "2026-12-07", to: "2026-12-12" });
  });
  it("nimmt am Sonntag die kommende Woche", () => {
    const sunday = new Date(2026, 11, 13, 18);
    expect(flyerValidity({ validFrom: null, validTo: null }, sunday)).toEqual({ from: "2026-12-14", to: "2026-12-19" });
  });
  it("ergänzt ein fehlendes Ende und verwirft Unsinn", () => {
    expect(flyerValidity({ validFrom: "2026-12-10", validTo: null }, NOW)).toEqual({ from: "2026-12-10", to: "2026-12-16" });
    expect(flyerValidity({ validFrom: "2026-12-12", validTo: "2026-12-01" }, NOW)).toEqual({ from: "2026-12-07", to: "2026-12-12" });
    expect(flyerValidity({ validFrom: "8.12.", validTo: "irgendwann" }, NOW)).toEqual({ from: "2026-12-07", to: "2026-12-12" });
  });
});

describe("Prospekt übernehmen", () => {
  let db: Db;
  beforeEach(async () => {
    db = await freshDb();
  });

  it("speichert geprüfte Angebote, lässt App-Preise aus und ordnet Produkte zu", async () => {
    const result = await saveImportedOffers(db, "34305", "edeka", FLYER, { now: NOW, sourceUrl: "https://www.edeka.de/maerkte/062240/prospekte/" });
    expect(result).toMatchObject({ store: "edeka", count: 3, loyaltySkipped: 1, rejected: 1, validTo: "2026-12-12" });
    expect(result.usable).toBeGreaterThanOrEqual(2);

    const saved = await listValidOffers(db, "34305", "2026-12-09");
    expect(saved.map((o) => o.provider)).toEqual(["import-edeka", "import-edeka", "import-edeka"]);
    const chicken = saved.find((o) => o.name === "Hähnchen-Brustfilet")!;
    expect(chicken).toMatchObject({ store: "edeka", priceCents: 599, oldPriceCents: 899, quantity: 1, unit: "kg", source: "Edeka-Prospekt (selbst übernommen)" });
    expect(chicken.productId).not.toBeNull();
    expect(saved.find((o) => o.name === "Spaghetti")?.brand).toBe("Barilla");

    const [log] = (await listFetchLog(db, "34305")).filter((l) => l.provider === "import-edeka");
    expect(log).toMatchObject({ ok: true, count: 3, fetchedOn: "2026-12-09" });
    expect(await importStatuses(db, "34305")).toEqual([expect.objectContaining({ provider: "import-edeka", label: "Edeka-Prospekt (selbst übernommen)" })]);
  });

  it("ersetzt beim nächsten Mal nur die Angebote dieses Ladens", async () => {
    await saveImportedOffers(db, "34305", "edeka", FLYER, { now: NOW });
    await saveImportedOffers(db, "34305", "rewe", { ...FLYER, offers: [FLYER.offers[1]] }, { now: NOW });
    await saveImportedOffers(db, "34305", "edeka", { ...FLYER, offers: [FLYER.offers[0]] }, { now: NOW });
    const saved = await listValidOffers(db, "34305", "2026-12-09");
    expect(saved.filter((o) => o.store === "edeka")).toHaveLength(1);
    expect(saved.filter((o) => o.store === "rewe")).toHaveLength(1);
  });

  it("blendet Testdaten des Ladens aus, sobald echte Angebote da sind", async () => {
    await refreshOffers(db, "34305", [new MockProvider(() => NOW)], { now: NOW });
    const before = await currentOffers(db, "34305", NOW);
    expect(before.some((o) => o.store === "edeka" && o.provider === "mock")).toBe(true);

    await saveImportedOffers(db, "34305", "edeka", FLYER, { now: NOW });
    const after = await currentOffers(db, "34305", NOW);
    expect(after.filter((o) => o.store === "edeka").every((o) => o.provider === "import-edeka")).toBe(true);
    // Andere Läden behalten ihre Testdaten
    expect(after.some((o) => o.store === "lidl" && o.provider === "mock")).toBe(true);
  });

  it("lehnt leere und abgelaufene Prospekte mit verständlicher Meldung ab", async () => {
    await expect(saveImportedOffers(db, "34305", "edeka", { ...FLYER, isFlyer: false, offers: [] }, { now: NOW })).rejects.toBeInstanceOf(ImportError);
    await expect(
      saveImportedOffers(db, "34305", "edeka", { ...FLYER, validFrom: "2026-11-30", validTo: "2026-12-05" }, { now: NOW }),
    ).rejects.toThrow("abgelaufen (gültig bis 05.12.2026)");
    await expect(saveImportedOffers(db, "34305", "edeka", { ...FLYER, offers: [FLYER.offers[4]] }, { now: NOW })).rejects.toThrow("unvollständig");
  });
});

describe("Erinnerung und Lesezeichen", () => {
  it("erinnert nur an eingerichtete Läden ohne gültige Übernahme", () => {
    const current = importedWeeks([
      { provider: "import-rewe", store: "rewe", validTo: "2026-12-12" },
      { provider: "mock", store: "edeka", validTo: "2026-12-12" },
    ]);
    expect(current).toEqual([{ store: "rewe", validTo: "2026-12-12", count: 1 }]);
    expect(
      storesDueForImport({
        favoriteStores: ["rewe", "lidl", "aldi", "edeka"],
        offerLinks: { edeka: "https://www.edeka.de/maerkte/062240/prospekte/", rewe: "https://www.rewe.de/angebote/" },
        importedBefore: ["mock", "import-aldi"],
        current,
      }),
    ).toEqual(["aldi", "edeka"]);
  });

  it("erkennt die Kette an der Adresse", () => {
    expect(storeFromUrl("https://www.edeka.de/maerkte/062240/prospekte/#prospekt-a65753c4")).toBe("edeka");
    expect(storeFromUrl("https://www.aldi-sued.de/de/angebote.html")).toBe("aldi");
    expect(storeFromUrl("https://edeka.de.example.com/")).toBeNull();
    expect(storeFromUrl("kein link")).toBeNull();
  });

  it("baut ein Lesezeichen, das nur Text kopiert und Teller öffnet", () => {
    const code = bookmarkletCode("http://localhost:3000");
    expect(code.startsWith("javascript:")).toBe(true);
    expect(code).toContain('"http://localhost:3000/angebote/uebernehmen?quelle="');
    expect(code).toContain("navigator.clipboard.writeText");
    expect(code).not.toContain("fetch(");
  });

  it("merkt sich nur https-Links je Laden", () => {
    let state = createInitialState(DEFAULT_PLAN);
    state = reducer(state, { type: "setOfferLink", store: "edeka", url: "https://www.edeka.de/maerkte/062240/prospekte/" });
    expect(state.settings.offerLinks.edeka).toBe("https://www.edeka.de/maerkte/062240/prospekte/");
    expect(reducer(state, { type: "setOfferLink", store: "rewe", url: "javascript:alert(1)" })).toBe(state);
    expect(reducer(state, { type: "setOfferLink", store: "edeka", url: null }).settings.offerLinks).toEqual({});

    const stored = JSON.parse(JSON.stringify(state));
    stored.settings.offerLinks.rewe = "http://unsicher.example/";
    const parsed = parseStoredState(stored, new Set(DEFAULT_PLAN), DEFAULT_PLAN)!;
    expect(parsed.settings.offerLinks).toEqual({ edeka: "https://www.edeka.de/maerkte/062240/prospekte/" });
    // Älterer Zustand ohne das Feld
    delete stored.settings.offerLinks;
    expect(parseStoredState(stored, new Set(DEFAULT_PLAN), DEFAULT_PLAN)!.settings.offerLinks).toEqual({});
  });
});

describe("KI-Auswertung des Prospekts", () => {
  /** Nachgebildete Streaming-Antwort der Messages-API (Server-Sent Events). */
  function streamingClient(text: string, capture: { body?: Record<string, unknown>; headers?: Headers }, stop = "end_turn") {
    const events = [
      { type: "message_start", message: { id: "msg_t", type: "message", role: "assistant", model: "m", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 5, output_tokens: 0 } } },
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
        capture.headers = new Headers(init?.headers);
        capture.body = JSON.parse(String(init?.body));
        return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
      }) as typeof fetch,
    });
  }

  it("schickt Text und Bilder als Daten, mit Structured Outputs und Ersatzmodell", async () => {
    const capture: { body?: Record<string, unknown>; headers?: Headers } = {};
    const extract = createFlyerExtractor(streamingClient(JSON.stringify(FLYER), capture), "test-model");
    const result = await extract({
      storeLabel: "Edeka",
      today: "2026-12-09",
      text: "Hähnchen-Brustfilet 1 kg 5,99",
      files: [{ kind: "image", mediaType: "image/png", data: Buffer.from("png") }],
    });
    expect(result.offers).toHaveLength(5);
    const body = capture.body!;
    expect(body).toMatchObject({ model: "test-model", stream: true, fallbacks: "default" });
    expect(body.output_config).toMatchObject({ effort: "medium", format: { type: "json_schema" } });
    expect(capture.headers?.get("anthropic-beta")).toContain("server-side-fallback-2026-07-01");
    const content = (body.messages as { content: { type: string; text?: string }[] }[])[0].content;
    expect(content[0].type).toBe("image");
    expect(content.at(-1)?.text).toContain("<angebotsseite>");
    expect(content.at(-1)?.text).toContain("Markt: Edeka");
  });

  it("meldet Ablehnung, abgeschnittene und kaputte Antworten", async () => {
    const input = { storeLabel: "Edeka", today: "2026-12-09", text: "x" };
    await expect(createFlyerExtractor(streamingClient("", {}, "refusal"), "m")(input)).rejects.toMatchObject({ code: "abgelehnt" });
    await expect(createFlyerExtractor(streamingClient("{", {}, "max_tokens"), "m")(input)).rejects.toThrow("mehreren Teilen");
    await expect(createFlyerExtractor(streamingClient('{"isFlyer":true}', {}), "m")(input)).rejects.toMatchObject({ code: "ungueltig" });
  });
});
