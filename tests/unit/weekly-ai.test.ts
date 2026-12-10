import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { AiSuggestion, RecipeSuggester } from "@/lib/ai/suggestions";
import { openDb } from "@/lib/db/client";
import { listRecipes } from "@/lib/db/recipes-repo";
import { aiAutomationEnabled, kickOffBackgroundJobs } from "@/lib/feed/background";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";
import { refreshWeeklyAiRecipes } from "@/lib/recipes/weekly-ai";

const dirs: string[] = [];
async function freshDb() {
  const dir = mkdtempSync(join(tmpdir(), "teller-wochen-ki-"));
  dirs.push(dir);
  return openDb(`file:${join(dir, "t.db")}`);
}
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const good: AiSuggestion = {
  title: "Hähnchen-Paprika-Pfanne mit Reis",
  teaser: "Hähnchen ist im Angebot.",
  minutes: 25,
  servings: 2,
  ingredients: ["300 g Hähnchenbrust", "2 Paprika", "150 g Basmatireis", "1 Zwiebel", "1 EL Öl", "Salz"],
  steps: ["Reis kochen.", "Hähnchen und Paprika braten.", "Würzen und servieren."],
  offersUsed: [],
};
const unknownStuff: AiSuggestion = {
  ...good,
  title: "Exotisches Gericht",
  ingredients: ["200 g Drachenfrucht", "100 g Yuzu-Paste", "1 Stück Galgant", "150 g Basmatireis"],
};

const NOW = new Date(2026, 11, 10); // Donnerstag, Woche ab 7.12.

describe("Wöchentliche KI-Rezepte", () => {
  it("speichert brauchbare Vorschläge einmal pro Woche in der Sammlung", async () => {
    const db = await freshDb();
    const suggester = vi.fn<RecipeSuggester>(async () => [good, unknownStuff]);
    const first = await refreshWeeklyAiRecipes(db, suggester, CATALOG_BY_ID, { plz: "10115", now: NOW });
    expect(first).toMatchObject({ ok: true, skipped: false, count: 1 });
    const saved = (await listRecipes(db)).filter((r) => r.source.kind === "ki");
    expect(saved.map((r) => r.title)).toEqual([good.title]);

    // Gleiche Woche: kein neuer KI-Aufruf
    const again = await refreshWeeklyAiRecipes(db, suggester, CATALOG_BY_ID, { plz: "10115", now: new Date(2026, 11, 13) });
    expect(again.skipped).toBe(true);
    expect(suggester).toHaveBeenCalledTimes(1);

    // Neue Woche: wieder
    await refreshWeeklyAiRecipes(db, suggester, CATALOG_BY_ID, { plz: "10115", now: new Date(2026, 11, 14) });
    expect(suggester).toHaveBeenCalledTimes(2);
  });

  it("Fehlschlag: heute nicht noch einmal, morgen schon", async () => {
    const db = await freshDb();
    const failing = vi.fn<RecipeSuggester>(async () => {
      throw new Error("Die KI ist gerade nicht erreichbar.");
    });
    expect(await refreshWeeklyAiRecipes(db, failing, CATALOG_BY_ID, { plz: "10115", now: NOW })).toMatchObject({ ok: false });
    expect((await refreshWeeklyAiRecipes(db, failing, CATALOG_BY_ID, { plz: "10115", now: NOW })).skipped).toBe(true);
    await refreshWeeklyAiRecipes(db, failing, CATALOG_BY_ID, { plz: "10115", now: new Date(2026, 11, 11) });
    expect(failing).toHaveBeenCalledTimes(2);
  });

  it("ohne Schlüssel: übersprungen", async () => {
    const db = await freshDb();
    expect(await refreshWeeklyAiRecipes(db, null, CATALOG_BY_ID, { plz: "10115", now: NOW })).toMatchObject({ ok: false, skipped: true });
  });
});

describe("KI-Automatik", () => {
  it("nur mit Schlüssel und abschaltbar", () => {
    expect(aiAutomationEnabled({})).toBe(false);
    expect(aiAutomationEnabled({ ANTHROPIC_API_KEY: "x" })).toBe(true);
    expect(aiAutomationEnabled({ ANTHROPIC_API_KEY: "x", TELLER_KI_AUTOMATIK: "aus" })).toBe(false);
  });

  it("stößt ohne Schlüssel nichts an", async () => {
    const db = await freshDb();
    expect(kickOffBackgroundJobs(db, "10115", NOW, {})).toBeNull();
  });
});
