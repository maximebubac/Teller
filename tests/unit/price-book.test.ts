import { describe, expect, it } from "vitest";
import type { MatchedOffer } from "@/lib/offers/types";
import { evaluateForStores, priceAt, priceRecipe } from "@/lib/planner/evaluate";
import { CATALOG, CATALOG_BY_ID } from "@/lib/prices/catalog";
import { buildProducts, regularFromOffer, resolvePrices, seedPriceRows, type PriceRow } from "@/lib/prices/price-book";
import { SEED_PRICES } from "@/lib/prices/seed-prices";
import type { Recipe } from "@/lib/core/types";

const row = (patch: Partial<PriceRow>): PriceRow => ({
  productId: "butter", store: "lidl", source: "startwert", cents: 219, label: "x", observedAt: "2026-12-01", estimated: false, ...patch,
});

const offer = (patch: Partial<MatchedOffer>): MatchedOffer => ({
  id: "o1", provider: "t", store: "kaufland", name: "Hähnchenbrustfilet", priceCents: 599, oldPriceCents: 749,
  quantity: 600, unit: "g", validFrom: "2026-12-07", validTo: "2026-12-12", category: "fleisch-fisch",
  source: "Test", productId: "haehnchen", confidence: 1, matchStatus: "auto", ...patch,
});

describe("Preisbasis", () => {
  it("hat für jedes Katalogprodukt Startwerte mit Quelle und Datum", () => {
    const rows = seedPriceRows();
    expect(new Set(rows.map((r) => r.productId))).toEqual(new Set(CATALOG.map((p) => p.id)));
    expect(rows.every((r) => r.label && /^\d{4}-\d{2}-\d{2}$/.test(r.observedAt))).toBe(true);
    expect(SEED_PRICES.every(([id]) => CATALOG_BY_ID.has(id))).toBe(true);
  });

  it("Korrektur schlägt Altpreis, Altpreis schlägt Startwert, neuerer Altpreis den älteren", () => {
    const rows = [
      row({}),
      row({ source: "angebot", cents: 229, observedAt: "2026-11-30" }),
      row({ source: "angebot", cents: 239, observedAt: "2026-12-07" }),
    ];
    expect(resolvePrices(rows).get("butter")!.get("lidl")!.cents).toBe(239);
    expect(resolvePrices([...rows, row({ source: "korrektur", cents: 199, observedAt: "2026-01-01" })]).get("butter")!.get("lidl")!.cents).toBe(199);
  });

  it("rechnet Altpreise auf die Katalogpackung um", () => {
    const haehnchen = CATALOG_BY_ID.get("haehnchen")!; // 1 kg
    expect(regularFromOffer(offer({}), haehnchen)).toBe(1248);
    expect(regularFromOffer(offer({ unit: "stk", quantity: 1 }), haehnchen)).toBeNull();
    expect(regularFromOffer(offer({ oldPriceCents: undefined }), haehnchen)).toBeNull();
  });
});

describe("Angebote in der Preisberechnung", () => {
  const products = new Map(
    buildProducts(CATALOG, resolvePrices(seedPriceRows()), [offer({})]).map((p) => [p.id, p]),
  );

  it("übernimmt Angebote mit abweichender Packungsgröße", () => {
    const price = products.get("haehnchen")!.prices.kaufland!;
    expect(price.offerCents).toBe(599);
    expect(price.offerPack).toEqual({ amount: 600, label: "600 g" });
    const choice = priceAt(products.get("haehnchen")!, "kaufland")!;
    expect(choice).toMatchObject({ isOffer: true, packAmount: 600, packCents: 599 });
    // Normalpreis für 600 g aus dem Kaufland-Startwert (1 kg)
    expect(choice.regularCents).toBeGreaterThan(599);
  });

  it("kauft ganze Angebotspackungen und weist die Ersparnis aus", () => {
    const recipe: Recipe = {
      id: "r", title: "T", shortTitle: "T", minutes: 10, servings: 2, diet: [], kind: "x",
      source: { kind: "web", name: "x", url: "https://x.example" }, steps: ["a"],
      ingredients: [{ amount: 800, unit: "g", name: "Hähnchen", productId: "haehnchen", baseQty: 800 }],
    };
    const evaluation = evaluateForStores([recipe], 2, ["kaufland"], products);
    expect(evaluation.items[0]).toMatchObject({ packs: 2, quantityLabel: "2 × 600 g", totalCents: 1198, isOffer: true });
    expect(evaluation.savedCents).toBeGreaterThan(0);
    expect(priceRecipe(recipe, 2, ["kaufland"], products).totalCents).toBe(Math.round((800 / 600) * 599));
  });

  it("ignoriert unsichere und abgelehnte Treffer", () => {
    for (const matchStatus of ["vorschlag", "abgelehnt", "keins"] as const) {
      const p = buildProducts(CATALOG, resolvePrices(seedPriceRows()), [offer({ matchStatus })]);
      expect(p.find((x) => x.id === "haehnchen")!.prices.kaufland!.offerCents).toBeUndefined();
    }
  });
});
