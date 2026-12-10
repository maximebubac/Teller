import { describe, expect, it } from "vitest";
import { createInitialState, parseStoredState, reducer } from "@/lib/app/state";
import { cleanStock, rollStock, stockLabel } from "@/lib/app/stock";
import type { StoreId } from "@/lib/core/stores";
import { PRODUCT_BY_ID } from "@/lib/mock/products";
import { DEFAULT_PLAN, RECIPE_BY_ID } from "@/lib/mock/recipes";
import { evaluatePlan } from "@/lib/planner/evaluate";
import { scorePlan } from "@/lib/planner/score";

const favorites: StoreId[] = ["rewe", "lidl", "aldi", "edeka"];
const aglio = RECIPE_BY_ID.get("aglio-olio")!;
const stockOf = (entries: Record<string, number>) => new Map(Object.entries(entries));

describe("Vorrat in der Einkaufsliste", () => {
  it("kauft nichts, was der Vorrat ganz deckt", () => {
    const without = evaluatePlan([aglio], 2, "alle", favorites, PRODUCT_BY_ID);
    const pasta = without.items.find((i) => i.productId === "spaghetti")!;
    expect(pasta.neededQty).toBe(250);

    const withStock = evaluatePlan([aglio], 2, "alle", favorites, PRODUCT_BY_ID, undefined, stockOf({ spaghetti: 300 }));
    expect(withStock.items.some((i) => i.productId === "spaghetti")).toBe(false);
    expect(withStock.totalCents).toBe(without.totalCents - pasta.totalCents);
    expect(withStock.fromStock).toEqual([
      expect.objectContaining({ productId: "spaghetti", name: "Spaghetti", usedQty: 250, neededQty: 250, unit: "g", complete: true }),
    ]);
  });

  it("kauft nur den Rest, wenn der Vorrat nicht reicht", () => {
    const evaluation = evaluatePlan([aglio], 4, "lidl", favorites, PRODUCT_BY_ID, undefined, stockOf({ spaghetti: 200 }));
    const pasta = evaluation.items.find((i) => i.productId === "spaghetti")!;
    expect(pasta.neededQty).toBe(300);
    expect(evaluation.fromStock[0]).toMatchObject({ usedQty: 200, neededQty: 500, complete: false });
  });

  it("bevorzugt beim Planen Rezepte, die den Vorrat aufbrauchen", () => {
    const plan = DEFAULT_PLAN.map((id) => RECIPE_BY_ID.get(id)!);
    const ctx = { persons: 2, mode: "alle" as const, favoriteStores: favorites, products: PRODUCT_BY_ID, budgetCents: 6000, budgetUse: "sparen" as const };
    const plain = scorePlan([aglio, ...plan.slice(1)], ctx);
    const stocked = scorePlan([aglio, ...plan.slice(1)], { ...ctx, stock: stockOf({ spaghetti: 500 }) });
    expect(stocked.breakdown.stockUsed).toBe(1);
    expect(stocked.score).toBeLessThan(plain.score);
  });
});

describe("Vorrat zur neuen Woche", () => {
  const lastWeek = evaluatePlan([aglio], 2, "lidl", favorites, PRODUCT_BY_ID, undefined, stockOf({ knoblauch: 1 }));

  it("übernimmt Reste gekaufter haltbarer Packungen und zieht Verbrauchtes ab", () => {
    const pasta = lastWeek.items.find((i) => i.productId === "spaghetti")!;
    const fresh = lastWeek.items.find((i) => PRODUCT_BY_ID.get(i.productId)?.aisle === "obst-gemuese");
    const checked: Record<string, true> = { spaghetti: true, ...(fresh ? { [fresh.productId]: true as const } : {}) };
    const next = rollStock({ knoblauch: 1, reis: 400 }, lastWeek, checked, PRODUCT_BY_ID);

    expect(next.spaghetti).toBe(pasta.packs * pasta.packAmount - pasta.neededQty);
    // Frisches wird nicht übernommen, Verbrauchtes fällt weg, Unberührtes bleibt
    if (fresh) expect(next[fresh.productId]).toBeUndefined();
    expect(next.reis).toBe(400);
    const usedGarlic = lastWeek.fromStock.find((u) => u.productId === "knoblauch");
    if (usedGarlic) expect(next.knoblauch ?? 0).toBeCloseTo(1 - usedGarlic.usedQty);
  });

  it("übernimmt nichts, was nicht abgehakt (gekauft) wurde", () => {
    expect(rollStock({}, lastWeek, {}, PRODUCT_BY_ID).spaghetti).toBeUndefined();
  });
});

describe("Vorrat im App-Zustand", () => {
  it("setzt, entfernt und prüft Einträge", () => {
    let state = createInitialState(DEFAULT_PLAN);
    state = reducer(state, { type: "setStock", productId: "spaghetti", qty: 250 });
    expect(state.stock).toEqual({ spaghetti: 250 });
    expect(reducer(state, { type: "setStock", productId: "spaghetti", qty: null }).stock).toEqual({});

    state = reducer(state, { type: "newWeek", week: "2026-12-14", plan: DEFAULT_PLAN, stock: { spaghetti: 750, reis: 0 } });
    expect(state.stock).toEqual({ spaghetti: 750 });

    const stored = JSON.parse(JSON.stringify(state));
    stored.stock.kaputt = "viel";
    expect(parseStoredState(stored, new Set(DEFAULT_PLAN), DEFAULT_PLAN)?.stock).toEqual({});
    delete stored.stock;
    expect(parseStoredState(stored, new Set(DEFAULT_PLAN), DEFAULT_PLAN)?.stock).toEqual({});
  });

  it("räumt Kleinstmengen weg und beschriftet verständlich", () => {
    expect(cleanStock({ a: 0.01, b: -5, c: 12.345 })).toEqual({ c: 12.3 });
    expect(stockLabel(250, "g")).toBe("250 g");
    expect(stockLabel(1500, "ml")).toBe("1,5 l");
    expect(stockLabel(2, "stk")).toBe("2 Stück");
  });
});
