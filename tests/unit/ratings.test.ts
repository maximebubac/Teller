import { describe, expect, it } from "vitest";
import { createInitialState, parseStoredState, reducer } from "@/lib/app/state";
import type { StoreId } from "@/lib/core/stores";
import { PRODUCT_BY_ID } from "@/lib/mock/products";
import { DEFAULT_PLAN, RECIPES, RECIPE_BY_ID } from "@/lib/mock/recipes";
import { enforcePreferences, optimizePlan } from "@/lib/planner/optimizer";
import { matchesPreferences } from "@/lib/planner/preferences";
import { scorePlan } from "@/lib/planner/score";

const favorites: StoreId[] = ["rewe", "lidl", "aldi", "edeka"];
const ctx = { persons: 2, mode: "alle" as const, favoriteStores: favorites, products: PRODUCT_BY_ID, budgetCents: 6000 };
const plan = DEFAULT_PLAN.map((id) => RECIPE_BY_ID.get(id)!);

describe("Rezepte bewerten", () => {
  it("speichert, hebt auf und prüft Bewertungen", () => {
    let state = createInitialState(DEFAULT_PLAN);
    state = reducer(state, { type: "rateRecipe", recipeId: "aglio-olio", rating: 1 });
    state = reducer(state, { type: "rateRecipe", recipeId: "chili-sin-carne", rating: -1 });
    expect(state.ratings).toEqual({ "aglio-olio": 1, "chili-sin-carne": -1 });
    expect(reducer(state, { type: "rateRecipe", recipeId: "aglio-olio", rating: null }).ratings).toEqual({ "chili-sin-carne": -1 });

    const stored = JSON.parse(JSON.stringify(state));
    stored.ratings.kaputt = 5;
    expect(parseStoredState(stored, new Set(DEFAULT_PLAN), DEFAULT_PLAN)?.ratings).toEqual({ "aglio-olio": 1, "chili-sin-carne": -1 });
  });

  it("plant „Nicht nochmal“ nie ein und ersetzt es im laufenden Plan", () => {
    const disliked = new Set([plan[0].id]);
    const prefs = { diet: "alles" as const, exclusions: [], disliked };
    expect(matchesPreferences(plan[0], prefs)).toBe(false);
    const adjusted = enforcePreferences(plan, RECIPES, ctx, prefs);
    expect(adjusted.map((r) => r.id)).not.toContain(plan[0].id);
    expect(adjusted.slice(1).map((r) => r.id)).toEqual(plan.slice(1).map((r) => r.id));

    const result = optimizePlan(RECIPES, ctx, { days: 7, seed: 3, preferences: prefs });
    expect(result.plan.map((r) => r.id)).not.toContain(plan[0].id);
  });

  it("gibt Lieblingsrezepten einen Bonus", () => {
    const plain = scorePlan(plan, ctx);
    const withLiked = scorePlan(plan, { ...ctx, liked: new Set([plan[0].id, plan[1].id]) });
    expect(withLiked.breakdown.liked).toBe(2);
    expect(withLiked.score).toBeLessThan(plain.score);
  });
});
