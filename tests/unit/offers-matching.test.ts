import { describe, expect, it } from "vitest";
import { cleanOfferName, matchOffer, matchOffers, overrideKey } from "@/lib/offers/matching";
import { buildMockOffers } from "@/lib/offers/mock-provider";
import { OfferSchema, unitPriceCents, type Offer } from "@/lib/offers/types";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";

const offer = (name: string, extra: Partial<Offer> = {}) => ({
  name,
  category: "sonstiges" as Offer["category"],
  quantity: 500,
  unit: "g" as const,
  ...extra,
});
const m = (name: string, extra: Partial<Offer> = {}) => matchOffer(offer(name, extra), CATALOG_BY_ID);

describe("Prospektnamen bereinigen", () => {
  it.each([
    ["Hähnchen-Brustfilets, frisch 1 kg", "hähnchen-brustfilets"],
    ["Spaghetti No. 5", "spaghetti"],
    ["Brokkoli, Klasse I", "brokkoli"],
    ["Süßkartoffeln aus Spanien", "süßkartoffeln"],
    ["Griechischer Feta g.U. 200 g", "griechischer feta"],
    ["Joghurt nach griechischer Art 10 %", "joghurt nach griechischer art"],
  ])("%s → %s", (raw, expected) => {
    expect(cleanOfferName(raw)).toBe(expected);
  });

  it("entfernt die Marke", () => {
    expect(cleanOfferName("Milbona Mozzarella", "Milbona")).toBe("mozzarella");
  });
});

describe("Angebot ↔ Produkt", () => {
  it.each([
    ["Hähnchen-Brustfilets, frisch", "haehnchen", "fleisch-fisch"],
    ["Rinderhackfleisch", "hack", "fleisch-fisch"],
    ["Hackfleisch vom Rind", "hack", "fleisch-fisch"],
    ["Cherry-Rispentomaten", "tomaten", "obst-gemuese"],
    ["Kokosnussmilch", "kokosmilch", "konserven"],
    ["Cheddar-Scheiben", "cheddar", "kuehlregal"],
    ["Gnocchi di patate", "gnocchi", "kuehlregal"],
    ["Basmati-Reis", "basmati", "trockenware"],
    ["Hokkaidokürbis", "kuerbis", "obst-gemuese"],
  ] as const)("%s → %s (sicher)", (name, productId, category) => {
    const r = m(name, { category });
    expect(r.productId).toBe(productId);
    expect(r.status).toBe("auto");
    expect(r.confidence).toBeGreaterThanOrEqual(0.7);
  });

  it("Grundwort zählt: Lachs-Frischkäse ist Frischkäse, kein Lachs", () => {
    const r = m("Lachs-Frischkäse", { category: "kuehlregal", quantity: 175 });
    expect(r.productId).toBe("frischkaese");
  });

  it("Zubereitete Ware („in Kräuteröl“) wird nur vorgeschlagen", () => {
    expect(m("Feta-Würfel in Kräuteröl", { category: "kuehlregal" }).status).toBe("vorschlag");
  });

  it("Non-Food und unbekannte Produkte passen nie", () => {
    expect(m("Kokos-Duschgel", { category: "drogerie", unit: "ml" })).toMatchObject({ productId: null, status: "keins" });
    expect(m("Bananen", { category: "obst-gemuese" }).productId).toBeNull();
    expect(m("Kaffee, gemahlen", { category: "getraenke" }).productId).toBeNull();
  });

  it("falsche Kategorie senkt die Sicherheit", () => {
    const right = m("Mozzarella", { category: "kuehlregal", quantity: 125 });
    const wrong = m("Mozzarella", { category: "trockenware", quantity: 125 });
    expect(wrong.confidence).toBeLessThan(right.confidence);
  });

  it("alle Testangebote sind gültig und werden plausibel zugeordnet", () => {
    const offers = buildMockOffers(new Date(2026, 11, 9)).map((o) => OfferSchema.parse(o));
    const matched = matchOffers(offers, "mock", CATALOG_BY_ID);
    const auto = matched.filter((o) => o.matchStatus === "auto");
    expect(auto.length).toBeGreaterThanOrEqual(24);
    expect(matched.filter((o) => o.matchStatus === "vorschlag").map((o) => o.name).sort()).toEqual([
      "Feta-Würfel in Kräuteröl",
    ]);
  });
});

describe("Nutzerentscheidungen", () => {
  const base = OfferSchema.parse({
    id: "x-1", store: "rewe", name: "Lachs-Frischkäse", priceCents: 149, oldPriceCents: 199,
    quantity: 175, unit: "g", validFrom: "2026-12-07", validTo: "2026-12-12", category: "kuehlregal", source: "Test",
  });

  it("bestätigt oder lehnt über den Schlüssel ab – auch für spätere Wochen", () => {
    const key = overrideKey(base);
    expect(key).toBe("rewe|lachs-frischkäse");
    const nextWeek = { ...base, id: "x-2", name: "Lachs-Frischkäse 175 g" };
    expect(overrideKey(nextWeek)).toBe(key);
    const [rejected] = matchOffers([nextWeek], "t", CATALOG_BY_ID, new Map([[key, null]]));
    expect(rejected).toMatchObject({ productId: null, matchStatus: "abgelehnt" });
    const [confirmed] = matchOffers([nextWeek], "t", CATALOG_BY_ID, new Map([[key, "lachs"]]));
    expect(confirmed).toMatchObject({ productId: "lachs", matchStatus: "bestaetigt", confidence: 1 });
  });
});

describe("Angebots-Schema", () => {
  const valid = {
    id: "a", store: "lidl", name: "Butter", priceCents: 179, oldPriceCents: 259, quantity: 250, unit: "g",
    validFrom: "2026-12-07", validTo: "2026-12-12", category: "kuehlregal", source: "Test",
  };

  it("akzeptiert gültige Angebote und berechnet den Grundpreis", () => {
    const o = OfferSchema.parse(valid);
    expect(unitPriceCents(o)).toBe(716);
    expect(unitPriceCents({ ...o, quantity: 1, unit: "kg", priceCents: 699 })).toBe(699);
  });

  it.each([
    ["Preis als Kommazahl", { priceCents: 1.79 }],
    ["Altpreis unter Angebotspreis", { oldPriceCents: 99 }],
    ["unbekannter Laden", { store: "netto" }],
    ["Zeitraum verkehrt", { validFrom: "2026-12-13" }],
    ["fremdes Bildschema", { imageUrl: "javascript:alert(1)" }],
  ])("lehnt ab: %s", (_label, patch) => {
    expect(OfferSchema.safeParse({ ...valid, ...patch }).success).toBe(false);
  });

  it("unbekannte Kategorie wird zu „sonstiges“", () => {
    expect(OfferSchema.parse({ ...valid, category: "tiernahrung" }).category).toBe("sonstiges");
  });
});

describe("Wechselnde Testangebote", () => {
  it("unterscheiden sich von Woche zu Woche und werden alle sicher zugeordnet", () => {
    const names = (d: Date) => buildMockOffers(d).map((o) => o.name);
    const w1 = names(new Date(2026, 11, 9));
    const w2 = names(new Date(2026, 11, 16));
    expect(w1).not.toEqual(w2);
    expect(new Set(w1).size).toBe(w1.length);
    for (let week = 0; week < 8; week++) {
      const offers = buildMockOffers(new Date(2026, 11, 9 + week * 7)).map((o) => OfferSchema.parse(o));
      const rotating = matchOffers(offers, "mock", CATALOG_BY_ID).slice(30);
      expect(rotating.filter((o) => o.matchStatus !== "auto").map((o) => o.name)).toEqual([]);
    }
  });
});
