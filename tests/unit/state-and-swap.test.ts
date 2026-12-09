import { describe, expect, it } from "vitest";
import { createInitialState, parseStoredState, reducer } from "@/lib/app/state";
import { PRODUCT_BY_ID } from "@/lib/mock/products";
import { DEFAULT_PLAN, RECIPES, RECIPE_BY_ID } from "@/lib/mock/recipes";
import { evaluatePlan } from "@/lib/planner/evaluate";
import { cheapenPlan, enforceDiet, matchesDiet, shufflePlan, swapCandidates } from "@/lib/planner/swap";
import { detectRecipeSource } from "@/lib/recipes/detect-source";

const ids = new Set(RECIPES.map((r) => r.id));
const plan = DEFAULT_PLAN.map((id) => RECIPE_BY_ID.get(id)!);

describe("Zustand", () => {
  it("setzt den Modus nur auf Lieblingsläden", () => {
    const s = createInitialState(DEFAULT_PLAN);
    expect(reducer(s, { type: "setMode", mode: "edeka" }).settings.mode).toBe("edeka");
    expect(reducer(s, { type: "setMode", mode: "penny" }).settings.mode).toBe("alle");
  });

  it("fällt auf „Alle“ zurück, wenn der aktive Laden abgewählt wird", () => {
    let s = reducer(createInitialState(DEFAULT_PLAN), { type: "setMode", mode: "edeka" });
    s = reducer(s, { type: "toggleFavorite", store: "edeka" });
    expect(s.settings.mode).toBe("alle");
    expect(s.settings.favoriteStores).not.toContain("edeka");
  });

  it("begrenzt Budget und Personen", () => {
    const s = reducer(createInitialState(DEFAULT_PLAN), { type: "updateSettings", patch: { budgetCents: -5, persons: 99 } });
    expect(s.settings.budgetCents).toBe(1000);
    expect(s.settings.persons).toBe(8);
  });

  it("verwirft kaputten Speicherinhalt und übernimmt gültigen", () => {
    expect(parseStoredState(null, ids)).toBeNull();
    expect(parseStoredState({ version: 1, plan: ["gibt-es-nicht"] }, ids)).toBeNull();
    const valid = JSON.parse(JSON.stringify(createInitialState(DEFAULT_PLAN)));
    expect(parseStoredState(valid, ids)).toEqual(createInitialState(DEFAULT_PLAN));
  });
});

describe("Tauschen und Neu planen (vorläufig)", () => {
  it("schlägt nur Rezepte außerhalb des Plans mit anderer Gerichtsart als die Nachbarn vor", () => {
    const candidates = swapCandidates(RECIPES, plan, 3, "alles"); // Do, Nachbarn: Bowl, Fisch
    expect(candidates.length).toBeGreaterThan(0);
    for (const c of candidates) {
      expect(DEFAULT_PLAN).not.toContain(c.id);
      expect(["bowl", "fisch"]).not.toContain(c.kind);
    }
  });

  it("plant ohne Duplikate und ohne gleiche Gerichtsart an Folgetagen", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const week = shufflePlan(RECIPES, "alles", 7, seed);
      expect(new Set(week.map((r) => r.id)).size).toBe(7);
      week.slice(1).forEach((r, i) => expect(r.kind).not.toBe(week[i].kind));
    }
  });

  it("ersetzt bei veganer Ernährung alle nicht-veganen Rezepte", () => {
    const vegan = enforceDiet(plan, RECIPES, "vegan", () => 0);
    expect(vegan.every((r) => matchesDiet(r, "vegan"))).toBe(true);
  });

  it("macht den Plan günstiger, bis das Budget reicht", () => {
    const totalOf = (p: readonly (typeof plan)[number][]) =>
      evaluatePlan(p, 2, "edeka", ["edeka"], PRODUCT_BY_ID).totalCents;
    const before = totalOf(plan);
    const budget = before - 1000;
    const after = cheapenPlan(plan, RECIPES, "alles", budget, totalOf);
    expect(totalOf(after)).toBeLessThan(before);
    expect(totalOf(after)).toBeLessThanOrEqual(budget);
  });
});

describe("Link-Erkennung", () => {
  it("erkennt TikTok, Instagram und Rezeptseiten", () => {
    expect(detectRecipeSource("https://www.tiktok.com/@x/video/1")).toMatchObject({ ok: true, kind: "tiktok" });
    expect(detectRecipeSource("https://vm.tiktok.com/abc")).toMatchObject({ ok: true, kind: "tiktok" });
    expect(detectRecipeSource("instagram.com/reel/xyz")).toMatchObject({ ok: true, kind: "instagram" });
    expect(detectRecipeSource("https://example.com/rezept")).toMatchObject({ ok: true, kind: "web" });
    expect(detectRecipeSource("  ")).toEqual({ ok: false, reason: "leer" });
    expect(detectRecipeSource("kein link")).toEqual({ ok: false, reason: "ungueltig" });
  });
});
