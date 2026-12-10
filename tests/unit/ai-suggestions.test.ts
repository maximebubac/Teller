import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { afterAll, describe, expect, it } from "vitest";
import { AiError } from "@/lib/ai/client";
import {
  createSuggester,
  MAX_OFFERS_IN_PROMPT,
  parseSuggestions,
  suggestionMessage,
  type AiSuggestion,
  type SuggestionInput,
} from "@/lib/ai/suggestions";
import { openDb, type Db } from "@/lib/db/client";
import { getRecipe } from "@/lib/db/recipes-repo";
import { MockProvider } from "@/lib/offers/mock-provider";
import { refreshOffers } from "@/lib/offers/service";
import type { MatchedOffer } from "@/lib/offers/types";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";
import {
  buildSuggestionRecipe,
  offersForSuggestions,
  respectsPreferences,
  saveSuggestion,
  suggestRecipes,
} from "@/lib/recipes/suggestion-service";

const dirs: string[] = [];
async function freshDb(): Promise<Db> {
  const dir = mkdtempSync(join(tmpdir(), "teller-ki-"));
  dirs.push(dir);
  return openDb(`file:${join(dir, "t.db")}`);
}
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const NOW = new Date(2026, 11, 9, 10);

const CURRY: AiSuggestion = {
  title: "Hähnchen-Curry mit Paprika",
  teaser: "Nutzt Hähnchenbrust von Lidl und Paprika von Aldi im Angebot.",
  servings: 2,
  minutes: 30,
  ingredients: ["400 g Hähnchenbrust", "2 Paprika", "400 ml Kokosmilch", "150 g Reis", "1 EL Currypulver", "Salz"],
  steps: ["Reis kochen.", "Hähnchen anbraten.", "Paprika und Kokosmilch zugeben und 10 Minuten köcheln."],
  offersUsed: ["Hähnchenbrustfilet"],
};
const VEGGIE: AiSuggestion = {
  ...CURRY,
  title: "Linsen-Dal",
  ingredients: ["200 g rote Linsen", "400 ml Kokosmilch", "1 Zwiebel", "2 Zehen Knoblauch"],
  offersUsed: [],
};

const BASE_INPUT: SuggestionInput = {
  offers: [{ name: "Hähnchenbrustfilet", store: "lidl", priceCents: 449, oldPriceCents: 599 }],
  persons: 2,
  diet: "alles",
  exclusions: [],
  knownTitles: ["Spaghetti Aglio e Olio"],
};

describe("KI-Vorschläge: Nachricht und Prüfung", () => {
  it("beschreibt Angebote, Personen, Ernährung und Ausschlüsse als Daten", () => {
    const text = suggestionMessage({ ...BASE_INPUT, diet: "vegetarisch", exclusions: ["Pilze"] });
    expect(text).toContain("Personen: 2");
    expect(text).toContain("vegetarisch (kein Fleisch, kein Fisch)");
    expect(text).toContain("Ohne: Pilze");
    expect(text).toContain("Vorhandene Rezepte: Spaghetti Aglio e Olio");
    expect(text).toMatch(/<angebote>\n- Hähnchenbrustfilet · Lidl · 4,49\s€ statt 5,99\s€\n<\/angebote>/);
  });

  it("begrenzt die Zahl der Angebote im Prompt", () => {
    const offers = Array.from({ length: 100 }, (_, i) => ({ name: `Angebot ${i}`, store: "aldi" as const, priceCents: 100 }));
    const lines = suggestionMessage({ ...BASE_INPUT, offers }).split("\n").filter((l) => l.startsWith("- Angebot"));
    expect(lines).toHaveLength(MAX_OFFERS_IN_PROMPT);
  });

  it("verwirft kaputte und doppelte Vorschläge und nimmt höchstens fünf", () => {
    const many = Array.from({ length: 7 }, (_, i) => ({ ...CURRY, title: `Gericht ${i}` }));
    const parsed = parseSuggestions({ recipes: [{ title: "x" }, CURRY, { ...CURRY }, ...many] });
    expect(parsed).toHaveLength(5);
    expect(parsed[0].title).toBe(CURRY.title);
    expect(new Set(parsed.map((s) => s.title)).size).toBe(5);
  });

  it("wirft AiError, wenn nichts Brauchbares kommt", () => {
    expect(() => parseSuggestions({ recipes: [{ title: "" }] })).toThrow(AiError);
    expect(() => parseSuggestions({ falsch: [] })).toThrow(AiError);
  });
});

describe("KI-Vorschläge: nachgebildete API", () => {
  function fakeClient(reply: () => unknown, capture: { body?: Record<string, unknown> }) {
    return new Anthropic({
      apiKey: "test-key",
      maxRetries: 0,
      fetch: (async (_url: RequestInfo | URL, init?: RequestInit) => {
        capture.body = JSON.parse(String(init?.body));
        return new Response(JSON.stringify(reply()), { status: 200, headers: { "content-type": "application/json" } });
      }) as typeof fetch,
    });
  }
  const message = (text: string, stop = "end_turn") => ({
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "test-model",
    content: [{ type: "text", text }],
    stop_reason: stop,
    stop_sequence: null,
    stop_details: null,
    usage: { input_tokens: 10, output_tokens: 10 },
  });

  it("fragt mit Structured Outputs an und liefert geprüfte Rezepte", async () => {
    const capture: { body?: Record<string, unknown> } = {};
    const client = fakeClient(() => message(JSON.stringify({ recipes: [CURRY, VEGGIE] })), capture);
    const result = await createSuggester(client, "test-model")(BASE_INPUT);
    expect(result.map((s) => s.title)).toEqual([CURRY.title, VEGGIE.title]);
    expect(capture.body?.output_config).toMatchObject({ effort: "low", format: { type: "json_schema" } });
    expect(String(capture.body?.system)).toContain("genau 5");
  });

  it("meldet Ablehnung und abgeschnittene Antworten", async () => {
    await expect(createSuggester(fakeClient(() => message("", "refusal"), {}), "m")(BASE_INPUT)).rejects.toMatchObject({ code: "abgelehnt" });
    await expect(createSuggester(fakeClient(() => message('{"recipes":[', "max_tokens"), {}), "m")(BASE_INPUT)).rejects.toMatchObject({
      code: "ungueltig",
    });
  });
});

describe("KI-Vorschläge: Rezepte und Speichern", () => {
  it("wählt Lebensmittel-Angebote der eigenen Läden, zugeordnete zuerst", () => {
    const offer = (o: Partial<MatchedOffer>): MatchedOffer =>
      ({ id: "x", store: "lidl", name: "x", priceCents: 100, quantity: 1, unit: "stk", validFrom: "2026-12-07", validTo: "2026-12-13", category: "trockenware", source: "t", provider: "mock", productId: null, confidence: 0, matchStatus: "keins", ...o }) as MatchedOffer;
    const picked = offersForSuggestions(
      [
        offer({ name: "Waschmittel", category: "drogerie" }),
        offer({ name: "Nudeln", productId: null }),
        offer({ name: "Hähnchen", productId: "haehnchen", matchStatus: "auto", oldPriceCents: 200 }),
        offer({ name: "Rewe-Käse", store: "rewe" }),
        offer({ name: "Abgelehnt", matchStatus: "abgelehnt" }),
      ],
      ["lidl", "aldi"],
    );
    expect(picked.map((o) => o.name)).toEqual(["Hähnchen", "Nudeln"]);
  });

  it("baut ein vollständiges Rezept mit Quelle „KI-Vorschlag“ und stabiler ID", () => {
    const a = buildSuggestionRecipe(CURRY, CATALOG_BY_ID);
    const b = buildSuggestionRecipe({ ...CURRY, teaser: "anders" }, CATALOG_BY_ID);
    expect(a.id).toBe(b.id);
    expect(a.source).toEqual({ kind: "ki", name: "KI-Vorschlag", url: "" });
    expect(a.status).toBe("vollstaendig");
    expect(a.caption).toBe(CURRY.teaser);
    expect(a.diet).toEqual([]);
    expect(a.ingredients.find((i) => i.name.includes("Hähnchen"))?.productId).toBeTruthy();
    expect(buildSuggestionRecipe(VEGGIE, CATALOG_BY_ID).diet).toEqual(["vegetarisch", "vegan"]);
  });

  it("prüft Ernährung und Ausschlüsse nach", () => {
    const curry = buildSuggestionRecipe(CURRY, CATALOG_BY_ID);
    expect(respectsPreferences(curry, "alles", [])).toBe(true);
    expect(respectsPreferences(curry, "vegetarisch", [])).toBe(false);
    expect(respectsPreferences(curry, "alles", ["Paprika"])).toBe(false);
  });

  it("schickt die Angebote der PLZ an die KI und filtert Unpassendes heraus", async () => {
    const db = await freshDb();
    await refreshOffers(db, "10115", [new MockProvider(() => NOW)], { now: NOW });
    let seen: SuggestionInput | null = null;
    const result = await suggestRecipes(
      db,
      { plz: "10115", persons: 3, diet: "vegetarisch", exclusions: [], stores: ["lidl", "aldi"] },
      async (input) => {
        seen = input;
        return [CURRY, VEGGIE];
      },
      CATALOG_BY_ID,
      NOW,
    );
    expect(seen!.offers.length).toBeGreaterThan(0);
    expect(seen!.offers.every((o) => o.store === "lidl" || o.store === "aldi")).toBe(true);
    expect(seen!.persons).toBe(3);
    expect(seen!.knownTitles.length).toBeGreaterThan(0);
    expect(result.previews.map((p) => p.recipe.title)).toEqual(["Linsen-Dal"]);
    expect(result.dropped).toBe(1);
    expect(await getRecipe(db, result.previews[0].recipe.id)).toBeNull(); // erst beim Übernehmen gespeichert
  });

  it("übernimmt einen Vorschlag genau einmal", async () => {
    const db = await freshDb();
    const first = await saveSuggestion(db, CURRY, CATALOG_BY_ID);
    const second = await saveSuggestion(db, CURRY, CATALOG_BY_ID);
    expect(first.existing).toBe(false);
    expect(second.existing).toBe(true);
    const stored = await getRecipe(db, first.recipe.id);
    expect(stored?.source.kind).toBe("ki");
    expect(stored?.imported).toBe(true);
    expect(stored?.steps).toHaveLength(3);
  });
});
