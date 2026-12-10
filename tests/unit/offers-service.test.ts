import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/lib/db/client";
import { listFetchLog, listValidOffers, saveOverride } from "@/lib/db/offers-repo";
import { listPriceRows } from "@/lib/db/prices-repo";
import { buildMockOffers, MockProvider } from "@/lib/offers/mock-provider";
import { refreshOffers, validateOffers } from "@/lib/offers/service";
import type { OfferProvider } from "@/lib/offers/types";

const dirs: string[] = [];
async function freshDb(): Promise<Db> {
  const dir = mkdtempSync(join(tmpdir(), "teller-offers-"));
  dirs.push(dir);
  return openDb(`file:${join(dir, "t.db")}`);
}
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const NOW = new Date(2026, 11, 9, 10); // Mittwoch, KW 50

class CountingProvider implements OfferProvider {
  calls = 0;
  constructor(readonly id: string, readonly label: string, private readonly impl: () => Promise<unknown[]>) {}
  async fetchOffers() {
    this.calls++;
    return this.impl();
  }
}

let db: Db;
beforeEach(async () => {
  db = await freshDb();
});

describe("Angebots-Cache", () => {
  it("ruft höchstens einmal pro Tag und PLZ ab", async () => {
    const mock = new MockProvider(() => NOW);
    const counting = new CountingProvider("mock", "Testdaten", () => mock.fetchOffers("10115", ["rewe", "lidl", "aldi", "edeka", "penny", "kaufland"]));
    await refreshOffers(db, "10115", [counting], { now: NOW });
    await refreshOffers(db, "10115", [counting], { now: new Date(2026, 11, 9, 18) });
    expect(counting.calls).toBe(1);
    await refreshOffers(db, "80331", [counting], { now: NOW });
    expect(counting.calls).toBe(2);
    await refreshOffers(db, "10115", [counting], { now: new Date(2026, 11, 10, 8) });
    expect(counting.calls).toBe(3);
    expect((await listValidOffers(db, "10115", "2026-12-09")).length).toBe(buildMockOffers(NOW).length);
  });

  it("eine ausgefallene Quelle stört die anderen nicht und behält ihre letzten Angebote", async () => {
    let fail = false;
    const flaky = new CountingProvider("flaky", "Wackelig", async () => {
      if (fail) throw new Error("Zeitüberschreitung");
      return [buildMockOffers(NOW)[0]].map((o) => ({ ...o, id: "flaky-1" }));
    });
    await refreshOffers(db, "10115", [new MockProvider(() => NOW), flaky], { now: NOW });
    fail = true;
    const statuses = await refreshOffers(db, "10115", [new MockProvider(() => NOW), flaky], { now: NOW, force: true });
    expect(statuses.find((s) => s.provider === "flaky")).toMatchObject({ ok: false, message: "Zeitüberschreitung" });
    expect(statuses.find((s) => s.provider === "mock")!.ok).toBe(true);
    const offers = await listValidOffers(db, "10115", "2026-12-09");
    expect(offers.some((o) => o.id === "flaky-1")).toBe(true);
    expect((await listFetchLog(db, "10115")).find((l) => l.provider === "flaky")!.ok).toBe(false);
  });

  it("verwirft ungültige Angebote und zählt sie", async () => {
    const good = buildMockOffers(NOW)[0];
    const { valid, rejected } = validateOffers([good, { ...good, priceCents: -1 }, { name: "kaputt" }, null]);
    expect(valid).toHaveLength(1);
    expect(rejected).toBe(3);
    const provider = new CountingProvider("p", "P", async () => [good, { ...good, id: "bad", store: "netto" }]);
    const [status] = await refreshOffers(db, "10115", [provider], { now: NOW });
    expect(status).toMatchObject({ ok: true, count: 1, rejected: 1 });
  });

  it("entfernt abgelaufene Angebote", async () => {
    await refreshOffers(db, "10115", [new MockProvider(() => NOW)], { now: NOW });
    await refreshOffers(db, "10115", [], { now: new Date(2026, 11, 20) });
    expect((await listValidOffers(db, "10115", "2026-12-09")).length).toBe(0);
  });

  it("aktualisiert den Normalpreis mit dem Altpreis aus dem Prospekt", async () => {
    await refreshOffers(db, "10115", [new MockProvider(() => NOW)], { now: NOW });
    const rows = await listPriceRows(db);
    const lidlChicken = rows.find((r) => r.productId === "haehnchen" && r.store === "lidl" && r.source === "angebot");
    expect(lidlChicken).toMatchObject({ cents: 999, label: "Altpreis aus Lidl-Prospekt", observedAt: "2026-12-07" });
    // Kaufland-Angebot (600 g) auf 1 kg umgerechnet
    const kaufland = rows.find((r) => r.productId === "haehnchen" && r.store === "kaufland" && r.source === "angebot");
    expect(kaufland?.cents).toBe(1248);
    // Unsichere Treffer ändern keine Preise
    expect(rows.some((r) => r.productId === "lachs" && r.store === "rewe" && r.source === "angebot")).toBe(false);
  });

  it("wendet gespeicherte Nutzerentscheidungen beim nächsten Abruf an", async () => {
    await saveOverride(db, "rewe|lachs-frischkäse", null);
    await refreshOffers(db, "10115", [new MockProvider(() => NOW)], { now: NOW });
    const offer = (await listValidOffers(db, "10115", "2026-12-09")).find((o) => o.name === "Lachs-Frischkäse");
    expect(offer).toMatchObject({ matchStatus: "abgelehnt", productId: null });
  });
});
