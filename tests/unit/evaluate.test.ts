import { describe, expect, it } from "vitest";
import type { Product, Recipe } from "@/lib/core/types";
import type { StoreId } from "@/lib/core/stores";
import { PRODUCT_BY_ID } from "@/lib/mock/products";
import { DEFAULT_PLAN, RECIPE_BY_ID } from "@/lib/mock/recipes";
import {
  aggregateNeeds,
  evaluatePlan,
  packsNeeded,
  priceRecipe,
  storeCombinations,
} from "@/lib/planner/evaluate";

const plan = DEFAULT_PLAN.map((id) => RECIPE_BY_ID.get(id)!);
const favorites: StoreId[] = ["rewe", "lidl", "aldi", "edeka"];

describe("Packungen", () => {
  it("rundet auf ganze Packungen auf, ohne Gleitkomma-Fehler", () => {
    expect(packsNeeded(0.1 + 0.2, 0.3)).toBe(1);
    expect(packsNeeded(401, 400)).toBe(2);
    expect(packsNeeded(0, 400)).toBe(0);
  });

  it("teilt Zutaten über Rezepte (Paprika aus Mo und Sa = eine Packung)", () => {
    const needs = aggregateNeeds(plan, 2);
    expect(needs.get("paprika")).toEqual({ qty: 500, recipeIds: ["ofengemuese-feta", "chili-sin-carne"] });
    const evaluation = evaluatePlan(plan, 2, "lidl", favorites, PRODUCT_BY_ID);
    expect(evaluation.items.find((i) => i.productId === "paprika")?.packs).toBe(1);
  });

  it("lässt Basis-Vorrat weg", () => {
    const evaluation = evaluatePlan(plan, 2, "alle", favorites, PRODUCT_BY_ID);
    expect(evaluation.items.some((i) => /salz|öl/i.test(i.name))).toBe(false);
  });

  it("skaliert nach Personen", () => {
    expect(aggregateNeeds(plan, 4).get("haehnchen")?.qty).toBe(800);
  });
});

describe("Einkaufsmodus „Nur ein Laden“", () => {
  it.each(favorites)("plant bei %s ausschließlich mit diesem Laden", (store) => {
    const evaluation = evaluatePlan(plan, 2, store, favorites, PRODUCT_BY_ID);
    expect(evaluation.stores).toEqual([store]);
    expect(evaluation.items.every((i) => i.store === store)).toBe(true);
    for (const recipe of plan) {
      const pricing = priceRecipe(recipe, 2, evaluation.allowedStores, PRODUCT_BY_ID);
      expect(pricing.ingredients.every((i) => i.pantry || i.store === store)).toBe(true);
    }
  });

  it("meldet Artikel, die der Laden nicht führt", () => {
    const dumplings = RECIPE_BY_ID.get("reispapier-dumplings")!;
    const evaluation = evaluatePlan([dumplings], 2, "lidl", favorites, PRODUCT_BY_ID);
    expect(evaluation.missing.map((m) => m.productId)).toEqual(["reispapier"]);
  });
});

describe("Einkaufsmodus „Alle“", () => {
  const all = evaluatePlan(plan, 2, "alle", favorites, PRODUCT_BY_ID);

  it("nutzt höchstens zwei Läden", () => {
    expect(all.stores.length).toBeGreaterThan(0);
    expect(all.stores.length).toBeLessThanOrEqual(2);
  });

  it("ist nie teurer als der günstigste Einzelladen", () => {
    const singles = favorites.map((s) => evaluatePlan(plan, 2, s, favorites, PRODUCT_BY_ID).totalCents);
    expect(all.totalCents).toBeLessThanOrEqual(Math.min(...singles));
  });

  it("summiert Gesamtpreis und Ersparnis konsistent", () => {
    expect(all.totalCents).toBe(all.items.reduce((s, i) => s + i.totalCents, 0));
    expect(all.savedCents).toBe(all.items.reduce((s, i) => s + i.savedCents, 0));
    expect(all.items.filter((i) => !i.isOffer).every((i) => i.savedCents === 0)).toBe(true);
  });

  it("bevorzugt einen Laden, wenn der zweite kaum spart", () => {
    const product = (id: string, rewe: number, lidl: number): Product => ({
      id,
      name: id,
      aisle: "trockenware",
      pack: { amount: 1, unit: "stk", label: "1 Stück" },
      prices: { rewe: { regularCents: rewe }, lidl: { regularCents: lidl } },
    });
    const products = new Map([
      ["a", product("a", 100, 150)],
      ["b", product("b", 200, 150)], // Lidl spart nur 50 ct < Aufschlag 150 ct
    ]);
    const recipe: Recipe = {
      id: "r", title: "r", shortTitle: "r", minutes: 1, servings: 1, diet: [], kind: "x",
      source: { kind: "web", name: "", url: "" }, steps: [],
      ingredients: [
        { amount: 1, unit: "", name: "a", productId: "a", baseQty: 1 },
        { amount: 1, unit: "", name: "b", productId: "b", baseQty: 1 },
      ],
    };
    const result = evaluatePlan([recipe], 1, "alle", ["rewe", "lidl"], products);
    expect(result.stores).toEqual(["rewe"]);
    expect(result.totalCents).toBe(300);
  });

  it("bildet alle Kombinationen bis zur Maximalgröße", () => {
    expect(storeCombinations(["rewe", "lidl", "aldi"], 2)).toHaveLength(6);
    expect(storeCombinations(["rewe", "lidl", "aldi", "edeka"], 2)).toHaveLength(10);
  });
});

describe("Rezeptpreise", () => {
  it("rechnet anteilig und erkennt Angebote", () => {
    const bowl = RECIPE_BY_ID.get("teriyaki-bowl")!;
    const pricing = priceRecipe(bowl, 2, ["lidl"], PRODUCT_BY_ID);
    // 400 g von 1 kg Hähnchen im Angebot für 6,99 € → 2,80 €
    expect(pricing.ingredients[0]).toMatchObject({ cents: 280, isOffer: true, store: "lidl" });
    expect(pricing.hasOffer).toBe(true);
    expect(pricing.perPortionCents).toBe(Math.round(pricing.totalCents / 2));
  });

  it("markiert geschätzte Preise", () => {
    const bowl = RECIPE_BY_ID.get("teriyaki-bowl")!;
    expect(priceRecipe(bowl, 2, ["aldi"], PRODUCT_BY_ID).estimated).toBe(true);
    expect(priceRecipe(bowl, 2, ["rewe"], PRODUCT_BY_ID).estimated).toBe(false);
  });
});

describe("Vergleichskosten", () => {
  it("stuft Rezepte mit fehlenden Zutaten hinter vollständige", async () => {
    const { comparableCost } = await import("@/lib/planner/evaluate");
    const dumplings = priceRecipe(RECIPE_BY_ID.get("reispapier-dumplings")!, 2, ["lidl"], PRODUCT_BY_ID);
    const dal = priceRecipe(RECIPE_BY_ID.get("linsen-dal")!, 2, ["lidl"], PRODUCT_BY_ID);
    expect(dumplings.totalCents).toBeLessThan(dal.totalCents);
    expect(comparableCost(dumplings)).toBeGreaterThan(comparableCost(dal));
  });
});
