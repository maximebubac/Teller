import { describe, expect, it } from "vitest";
import { createInitialState, parseStoredState, reducer } from "@/lib/app/state";
import { DEFAULT_PLAN, RECIPES } from "@/lib/mock/recipes";
import { detectRecipeSource } from "@/lib/recipes/detect-source";

const ids = new Set(RECIPES.map((r) => r.id));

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

describe("Begrüßung", () => {
  const known = new Set(RECIPES.map((r) => r.id));
  it("zeigt sie neuen Nutzern, bis sie erledigt ist", () => {
    const fresh = createInitialState(DEFAULT_PLAN);
    expect(fresh.welcomeDone).toBe(false);
    const done = reducer(fresh, { type: "finishWelcome" });
    expect(done.welcomeDone).toBe(true);
    expect(reducer(done, { type: "finishWelcome" })).toBe(done);
  });

  it("gespeicherter Zustand ohne das Feld (bisherige Nutzer) bekommt keine Begrüßung", () => {
    const old: Record<string, unknown> = { ...createInitialState(DEFAULT_PLAN) };
    delete old.welcomeDone;
    expect(parseStoredState(old, known, DEFAULT_PLAN)?.welcomeDone).toBe(true);
    expect(parseStoredState({ ...old, welcomeDone: false }, known, DEFAULT_PLAN)?.welcomeDone).toBe(false);
  });
});
