import { describe, expect, it } from "vitest";
import type { Recipe } from "@/lib/core/types";
import type { StoreId } from "@/lib/core/stores";
import { PRODUCT_BY_ID } from "@/lib/mock/products";
import { DEFAULT_PLAN, RECIPES, RECIPE_BY_ID } from "@/lib/mock/recipes";
import { plannerConfig, type PlannerConfig } from "@/lib/planner/config";
import { evaluatePlan } from "@/lib/planner/evaluate";
import {
  cheapenPlan,
  enforcePreferences,
  improve,
  optimizePlan,
  plannablePool,
  rankSwapCandidates,
} from "@/lib/planner/optimizer";
import { excludedIngredient, matchesDiet, type Preferences } from "@/lib/planner/preferences";
import { scorePlan, type PlanContext } from "@/lib/planner/score";

const favorites: StoreId[] = ["rewe", "lidl", "aldi", "edeka"];
const all: Preferences = { diet: "alles", exclusions: [] };
const plan = DEFAULT_PLAN.map((id) => RECIPE_BY_ID.get(id)!);
const ctx = (patch: Partial<PlanContext> = {}): PlanContext => ({
  persons: 2,
  mode: "alle",
  favoriteStores: favorites,
  products: PRODUCT_BY_ID,
  budgetCents: 6000,
  ...patch,
});
const ids = (p: readonly Recipe[]) => p.map((r) => r.id);
const noAdjacentKind = (p: readonly Recipe[]) => p.slice(1).every((r, i) => r.kind !== p[i].kind);

describe("Bewertungsfunktion", () => {
  it("bestraft Budgetüberschreitung stärker als die Kosten selbst", () => {
    const relaxed = scorePlan(plan, ctx({ budgetCents: 100_000, budgetUse: "sparen" }));
    const tight = scorePlan(plan, ctx({ budgetCents: relaxed.breakdown.costCents - 500, budgetUse: "sparen" }));
    expect(tight.breakdown.overBudgetCents).toBe(500);
    expect(tight.score - relaxed.score).toBe(500 * plannerConfig.weights.overBudgetFactor);
  });

  it("„Ausschöpfen“ bestraft ungenutztes Budget unter dem Zielwert, „Sparen“ nicht", () => {
    const cost = scorePlan(plan, ctx()).breakdown.costCents;
    const budgetCents = Math.ceil((cost + 1000) / plannerConfig.budgetTargetShare);
    const fill = scorePlan(plan, ctx({ budgetCents }));
    expect(fill.breakdown.underTargetCents).toBe(Math.round(budgetCents * plannerConfig.budgetTargetShare) - cost);
    const fillMore = scorePlan(plan, ctx({ budgetCents: budgetCents + 1000 }));
    expect(fillMore.score).toBeGreaterThan(fill.score);
    const save = scorePlan(plan, ctx({ budgetCents, budgetUse: "sparen" }));
    expect(save.breakdown.underTargetCents).toBe(fill.breakdown.underTargetCents); // gleiche Messung …
    expect(scorePlan(plan, ctx({ budgetCents: budgetCents + 1000, budgetUse: "sparen" })).score).toBe(save.score); // … ohne Strafe
  });

  it("zählt Hauptzutaten-Gruppen: nicht jeden Tag Rind", () => {
    const beef = ["hueftsteak-rosmarinkartoffeln", "rumpsteak-champignonrahm", "rindergulasch-kartoffeln"].map(
      (id) => RECIPE_BY_ID.get(id)!,
    );
    const { breakdown } = scorePlan(beef, ctx());
    expect(breakdown.sameProtein).toBe(2);
    expect(breakdown.sameProteinExtra).toBe(1);
  });

  it("zählt Angebote, geteilte Zutaten und gleiche Gerichtsart an Folgetagen", () => {
    const { breakdown } = scorePlan(plan, ctx());
    expect(breakdown.offers).toBeGreaterThan(0);
    expect(breakdown.shared).toBeGreaterThan(0); // Paprika in Mo und Sa
    const pasta = RECIPES.filter((r) => r.kind === "pasta").slice(0, 2);
    expect(pasta).toHaveLength(2);
    expect(scorePlan(pasta, ctx()).breakdown.adjacentSameKind).toBe(1);
    expect(scorePlan([pasta[0], plan[0], pasta[1]], ctx()).breakdown.adjacentSameKind).toBe(0);
  });

  it("Gewichte kommen aus der Konfiguration", () => {
    const noOffers: PlannerConfig = { ...plannerConfig, weights: { ...plannerConfig.weights, offerBonusCents: 0 } };
    const a = scorePlan(plan, ctx());
    const b = scorePlan(plan, ctx({ config: noOffers }));
    expect(b.score - a.score).toBe(a.breakdown.offers * plannerConfig.weights.offerBonusCents);
  });
});

describe("Optimierer – Modus „Alle“", () => {
  const result = optimizePlan(RECIPES, ctx(), { days: 7, seed: 1, preferences: all });

  it("plant 7 verschiedene, vollständige Rezepte mit Abwechslung", () => {
    expect(result.plan).toHaveLength(7);
    expect(new Set(ids(result.plan)).size).toBe(7);
    expect(noAdjacentKind(result.plan)).toBe(true);
  });

  it("bleibt unter dem Budget und schlägt Zufallspläne deutlich", () => {
    const e = evaluatePlan(result.plan, 2, "alle", favorites, PRODUCT_BY_ID);
    expect(e.totalCents).toBeLessThanOrEqual(6000);
    expect(e.stores.length).toBeLessThanOrEqual(plannerConfig.maxStores);
    expect(scorePlan(result.plan, ctx()).score).toBeLessThan(scorePlan(plan, ctx()).score);
  });

  it("schöpft das Budget aus: knapp unter dem Budget, mit Fleisch oder Fisch", () => {
    const cost = evaluatePlan(result.plan, 2, "alle", favorites, PRODUCT_BY_ID).totalCents;
    expect(cost).toBeGreaterThanOrEqual(6000 * 0.9);
    expect(cost).toBeLessThanOrEqual(6000);
    expect(result.plan.filter((r) => r.diet.length === 0).length).toBeGreaterThanOrEqual(3);
  });

  it("„Sparen“ plant deutlich günstiger als „Ausschöpfen“", () => {
    const thrifty = optimizePlan(RECIPES, ctx({ budgetUse: "sparen" }), { days: 7, seed: 1, preferences: all });
    const cost = (p: Recipe[]) => evaluatePlan(p, 2, "alle", favorites, PRODUCT_BY_ID).totalCents;
    expect(cost(thrifty.plan)).toBeLessThan(cost(result.plan) - 1500);
  });

  it("nutzt Angebote und geteilte Zutaten", () => {
    const { breakdown } = scorePlan(result.plan, ctx());
    expect(breakdown.offers).toBeGreaterThanOrEqual(3);
    expect(breakdown.shared).toBeGreaterThanOrEqual(2);
  });

  it("ist für denselben Startwert reproduzierbar", () => {
    expect(ids(optimizePlan(RECIPES, ctx(), { days: 7, seed: 1, preferences: all }).plan)).toEqual(ids(result.plan));
  });

  it("„Neu planen“ bringt neue Rezepte, ohne viel teurer zu werden", () => {
    const next = optimizePlan(RECIPES, ctx({ previous: ids(result.plan) }), { days: 7, seed: 2, preferences: all });
    const overlap = next.plan.filter((r) => result.plan.some((x) => x.id === r.id)).length;
    expect(overlap).toBeLessThanOrEqual(4);
    const cost = (p: Recipe[]) => evaluatePlan(p, 2, "alle", favorites, PRODUCT_BY_ID).totalCents;
    expect(cost(next.plan)).toBeLessThanOrEqual(6000);
    expect(cost(next.plan)).toBeLessThan(cost(result.plan) + 1500);
  });

  it("verwendet nie unvollständige Rezepte", () => {
    const broken: Recipe = { ...RECIPES[0], id: "kaputt", status: "unvollstaendig", ingredients: [] };
    expect(plannablePool([broken, ...RECIPES], all).some((r) => r.id === "kaputt")).toBe(false);
  });

  it("lokale Verbesserung macht einen Plan nie schlechter", () => {
    const before = scorePlan(plan, ctx()).score;
    expect(improve(plan, plannablePool(RECIPES, all), ctx(), 3).score).toBeLessThanOrEqual(before);
  });
});

describe("Optimierer – Modus „Nur ein Laden“", () => {
  for (const store of favorites) {
    it(`kauft im Modus „Nur ${store}“ ausschließlich dort`, () => {
      const result = optimizePlan(RECIPES, ctx({ mode: store, budgetCents: 8000 }), { days: 7, seed: 3, preferences: all });
      const e = evaluatePlan(result.plan, 2, store, favorites, PRODUCT_BY_ID);
      expect(e.items.every((i) => i.store === store)).toBe(true);
      expect(e.missing).toHaveLength(0); // meidet Rezepte mit Artikeln, die der Laden nicht führt
    });
  }

  it("meidet im Lidl-Modus das Rezept mit Reispapier (bei Lidl nicht geführt)", () => {
    const result = optimizePlan(RECIPES, ctx({ mode: "lidl" }), { days: 7, seed: 4, preferences: all });
    expect(ids(result.plan)).not.toContain("reispapier-dumplings");
  });

  it("macht einen zu teuren Plan günstiger und tauscht nur, was nötig ist", () => {
    const edeka = ctx({ mode: "edeka" });
    const before = evaluatePlan(plan, 2, "edeka", favorites, PRODUCT_BY_ID).totalCents;
    const budget = before - 800;
    const result = cheapenPlan(plan, RECIPES, { ...edeka, budgetCents: budget }, all);
    const after = evaluatePlan(result.plan, 2, "edeka", favorites, PRODUCT_BY_ID).totalCents;
    expect(after).toBeLessThanOrEqual(budget);
    const changed = result.plan.filter((r, i) => r.id !== plan[i].id).length;
    expect(changed).toBeGreaterThan(0);
    expect(changed).toBeLessThanOrEqual(4);
  });

  it("lässt einen Plan unverändert, der schon passt und günstig ist", () => {
    const thrifty = ctx({ budgetUse: "sparen" });
    const optimal = optimizePlan(RECIPES, thrifty, { days: 7, seed: 1, preferences: all }).plan;
    expect(ids(cheapenPlan(optimal, RECIPES, thrifty, all).plan)).toEqual(ids(optimal));
  });
});

describe("Tauschen und Vorlieben", () => {
  it("schlägt nur Rezepte außerhalb des Plans vor, beste zuerst", () => {
    const ranked = rankSwapCandidates(plan, 3, RECIPES, ctx(), all);
    expect(ranked.length).toBeGreaterThan(0);
    expect(ranked.every((r) => !DEFAULT_PLAN.includes(r.id))).toBe(true);
    const score = (r: Recipe) => {
      const next = [...plan];
      next[3] = r;
      return scorePlan(next, ctx()).score;
    };
    expect(score(ranked[0])).toBeLessThanOrEqual(score(ranked.at(-1)!));
  });

  it("ersetzt bei veganer Ernährung alle nicht-veganen Rezepte", () => {
    const vegan = enforcePreferences(plan, RECIPES, ctx(), { diet: "vegan", exclusions: [] });
    expect(vegan.every((r) => matchesDiet(r, "vegan"))).toBe(true);
    expect(new Set(ids(vegan)).size).toBe(7);
  });

  it("respektiert Ausschlüsse", () => {
    const bowl = RECIPE_BY_ID.get("teriyaki-bowl")!;
    expect(excludedIngredient(bowl, ["Brokkoli"])).toBe("Brokkoli");
    expect(excludedIngredient(RECIPE_BY_ID.get("shakshuka")!, ["Ei"])).toBe("Eier");
    expect(excludedIngredient(RECIPE_BY_ID.get("tomatensuppe")!, ["Ei"])).toBeNull();
    expect(excludedIngredient(bowl, ["karotte"])).toBe("Karotten");
    const prefs = { diet: "alles" as const, exclusions: ["brokkoli"] };
    expect(enforcePreferences(plan, RECIPES, ctx(), prefs).every((r) => excludedIngredient(r, ["brokkoli"]) === null)).toBe(true);
    const planned = optimizePlan(RECIPES, ctx(), { days: 7, seed: 5, preferences: prefs }).plan;
    expect(planned.every((r) => excludedIngredient(r, ["brokkoli"]) === null)).toBe(true);
  });

  it("rechnet schnell genug für einen Tipp (unter 1,5 s)", () => {
    const start = performance.now();
    optimizePlan(RECIPES, ctx(), { days: 7, seed: 9, preferences: all });
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
