import { describe, expect, it } from "vitest";
import { createInitialState, parseStoredState, reducer } from "@/lib/app/state";
import { PRODUCT_BY_ID } from "@/lib/mock/products";
import { DEFAULT_PLAN, RECIPES, RECIPE_BY_ID } from "@/lib/mock/recipes";
import { evaluatePlan } from "@/lib/planner/evaluate";
import { cheapenPlan, enforcePreferences, excludedIngredient, matchesDiet, shufflePlan, swapCandidates } from "@/lib/planner/swap";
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
    expect(parseStoredState(null, ids, DEFAULT_PLAN)).toBeNull();
    expect(parseStoredState({ version: 1, plan: ["gibt-es-nicht"] }, ids, DEFAULT_PLAN)).toBeNull();
    const valid = JSON.parse(JSON.stringify(createInitialState(DEFAULT_PLAN)));
    expect(parseStoredState(valid, ids, DEFAULT_PLAN)).toEqual(createInitialState(DEFAULT_PLAN));
  });

  it("ersetzt gelöschte Rezepte im Plan und repariert einzelne Felder", () => {
    const stored = JSON.parse(JSON.stringify(createInitialState(DEFAULT_PLAN)));
    stored.plan[2] = "geloeschtes-rezept";
    stored.settings.diet = "fleischlos";
    stored.settings.plz = "abc";
    const parsed = parseStoredState(stored, ids, DEFAULT_PLAN)!;
    expect(parsed.plan[2]).toBe(DEFAULT_PLAN[2]);
    expect(parsed.settings.diet).toBe("alles");
    expect(parsed.settings.plz).toBe("10115");
  });

  it("verwaltet Ausschlüsse ohne Doppelte", () => {
    let s = reducer(createInitialState(DEFAULT_PLAN), { type: "addExclusion", word: " Pilze " });
    s = reducer(s, { type: "addExclusion", word: "pilze" });
    s = reducer(s, { type: "addExclusion", word: "x" });
    expect(s.settings.exclusions).toEqual(["Pilze"]);
    expect(reducer(s, { type: "removeExclusion", word: "Pilze" }).settings.exclusions).toEqual([]);
  });
});

describe("Tauschen und Neu planen (vorläufig)", () => {
  it("schlägt nur Rezepte außerhalb des Plans mit anderer Gerichtsart als die Nachbarn vor", () => {
    const candidates = swapCandidates(RECIPES, plan, 3, { diet: "alles", exclusions: [] }); // Do, Nachbarn: Bowl, Fisch
    expect(candidates.length).toBeGreaterThan(0);
    for (const c of candidates) {
      expect(DEFAULT_PLAN).not.toContain(c.id);
      expect(["bowl", "fisch"]).not.toContain(c.kind);
    }
  });

  it("plant ohne Duplikate und ohne gleiche Gerichtsart an Folgetagen", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const week = shufflePlan(RECIPES, { diet: "alles", exclusions: [] }, 7, seed);
      expect(new Set(week.map((r) => r.id)).size).toBe(7);
      week.slice(1).forEach((r, i) => expect(r.kind).not.toBe(week[i].kind));
    }
  });

  it("ersetzt bei veganer Ernährung alle nicht-veganen Rezepte", () => {
    const vegan = enforcePreferences(plan, RECIPES, { diet: "vegan", exclusions: [] }, () => 0);
    expect(vegan.every((r) => matchesDiet(r, "vegan"))).toBe(true);
  });

  it("respektiert Ausschlüsse", () => {
    const bowl = RECIPE_BY_ID.get("teriyaki-bowl")!;
    expect(excludedIngredient(bowl, ["Brokkoli"])).toBe("Brokkoli");
    expect(excludedIngredient(RECIPE_BY_ID.get("shakshuka")!, ["Ei"])).toBe("Eier");
    expect(excludedIngredient(RECIPE_BY_ID.get("tomatensuppe")!, ["Ei"])).toBeNull(); // kein Treffer in „Speise…“
    expect(excludedIngredient(bowl, ["karotte"])).toBe("Karotten");
    const noBroccoli = enforcePreferences(plan, RECIPES, { diet: "alles", exclusions: ["brokkoli"] }, () => 0);
    expect(noBroccoli.every((r) => excludedIngredient(r, ["brokkoli"]) === null)).toBe(true);
  });

  it("macht den Plan günstiger, bis das Budget reicht", () => {
    const totalOf = (p: readonly (typeof plan)[number][]) =>
      evaluatePlan(p, 2, "edeka", ["edeka"], PRODUCT_BY_ID).totalCents;
    const before = totalOf(plan);
    const budget = before - 1000;
    const after = cheapenPlan(plan, RECIPES, { diet: "alles", exclusions: [] }, budget, totalOf);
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
