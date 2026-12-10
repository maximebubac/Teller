import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { afterAll, describe, expect, it, vi } from "vitest";
import { AiError } from "@/lib/ai/client";
import { openDb, type Db } from "@/lib/db/client";
import { listRecipes, saveRecipe } from "@/lib/db/recipes-repo";
import { currentFeed, refreshViralFeed, WEEKLY_IDEAS, weeklyIdeas, type ViralFeedDeps } from "@/lib/feed/service";
import { RECIPES } from "@/lib/mock/recipes";
import { createViralSearch, parseCandidates, type ViralCandidate } from "@/lib/feed/viral-search";
import type { Recipe } from "@/lib/core/types";

const dirs: string[] = [];
async function freshDb(): Promise<Db> {
  const dir = mkdtempSync(join(tmpdir(), "teller-feed-"));
  dirs.push(dir);
  return openDb(`file:${join(dir, "t.db")}`);
}
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const NOW = new Date(2026, 11, 10, 6);
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

function recipe(id: string, url: string, kind: Recipe["source"]["kind"] = "tiktok", ingredients = 1): Recipe {
  return {
    id,
    title: id,
    shortTitle: id,
    minutes: 20,
    servings: 2,
    diet: [],
    kind: "pasta",
    source: { kind, name: kind, url },
    imported: true,
    status: "vollstaendig",
    ingredients: Array.from({ length: ingredients }, () => ({ amount: 200, unit: "g", name: "Spaghetti", baseQty: 200, productId: "spaghetti" })),
    steps: ["Kochen."],
  };
}

const CANDIDATES: ViralCandidate[] = [
  { url: "https://www.tiktok.com/@a/video/1", platform: "tiktok", title: "Feta-Pasta", reason: "2 Mio. Aufrufe" },
  { url: "https://www.instagram.com/reel/abc", platform: "instagram", title: "Reel", reason: "" },
  { url: "https://www.example-rezepte.de/curry", platform: "web", title: "Curry", reason: "Platz 1 der Trendliste" },
  { url: "https://www.tiktok.com/@b/video/2", platform: "tiktok", title: "Leer", reason: "" },
];

function deps(db: Db, over: Partial<ViralFeedDeps> = {}): ViralFeedDeps {
  return {
    search: async () => CANDIDATES,
    sourceReady: (id) => id !== "instagram",
    importWeb: async (url) => {
      const r = recipe("curry", url, "web");
      await saveRecipe(db, r);
      return { ok: true, recipe: r, warnings: [], existing: false };
    },
    importSocial: async (_p, url) => {
      if (url.endsWith("/2")) return { ok: true, recipe: recipe("leer", url, "tiktok", 0), warnings: [], existing: false };
      const r = recipe("feta-pasta", url);
      await saveRecipe(db, r);
      return { ok: true, recipe: r, warnings: [], existing: false };
    },
    ...over,
  };
}

describe("Kandidaten der Websuche", () => {
  it("verwirft ungültige Einträge und Dubletten einzeln", () => {
    const list = parseCandidates({
      rezepte: [
        CANDIDATES[0],
        CANDIDATES[0],
        { url: "http://unsicher.example/x", platform: "web", title: "X", reason: "" },
        { url: "https://x.example", platform: "youtube", title: "Y", reason: "" },
        CANDIDATES[2],
      ],
    });
    expect(list.map((c) => c.url)).toEqual([CANDIDATES[0].url, CANDIDATES[2].url]);
    expect(() => parseCandidates({ falsch: 1 })).toThrow(AiError);
  });

  it("nutzt Websuche + Eintrage-Werkzeug und setzt nach pause_turn fort", async () => {
    const bodies: Record<string, unknown>[] = [];
    const replies = [
      { stop_reason: "pause_turn", content: [{ type: "text", text: "Suche läuft …" }] },
      { stop_reason: "tool_use", content: [{ type: "tool_use", id: "tu_1", name: "feed_eintragen", input: { rezepte: [CANDIDATES[0]] } }] },
    ];
    const client = new Anthropic({
      apiKey: "test",
      maxRetries: 0,
      fetch: (async (_u: RequestInfo | URL, init?: RequestInit) => {
        bodies.push(JSON.parse(String(init?.body)));
        const r = replies[bodies.length - 1];
        return json({ id: "m", type: "message", role: "assistant", model: "m", stop_sequence: null, stop_details: null, usage: { input_tokens: 1, output_tokens: 1 }, ...r });
      }) as typeof fetch,
    });
    const found = await createViralSearch(client, "test-model")("2026-12-10");
    expect(found).toEqual([CANDIDATES[0]]);
    expect(bodies).toHaveLength(2);
    const tools = bodies[0].tools as { type?: string; name: string; strict?: boolean }[];
    expect(tools[0]).toMatchObject({ type: "web_search_20260318", name: "web_search", max_uses: 8 });
    expect(tools[1]).toMatchObject({ name: "feed_eintragen", strict: true });
    expect(bodies[0].tool_choice).toBeUndefined();
    // Fortsetzung: bisherige Antwort als letzte Assistenten-Nachricht
    const messages = bodies[1].messages as { role: string }[];
    expect(messages.at(-1)?.role).toBe("assistant");
  });
});

describe("Viral-Feed-Dienst", () => {
  it("übernimmt nur ladbare, planbare Links und speichert den Rang", async () => {
    const db = await freshDb();
    const status = await refreshViralFeed(db, deps(db), { now: NOW });
    expect(status).toMatchObject({ ok: true, skipped: false, count: 2 });
    expect(status.message).toMatch(/2 Links verworfen/);

    const recipes = await listRecipes(db);
    const feed = await currentFeed(db, recipes, NOW);
    expect(feed).toMatchObject({ kind: "ki-websuche", day: "2026-12-10", recipeIds: ["feta-pasta", "curry"] });
    expect(feed.reasons).toEqual({ "feta-pasta": "2 Mio. Aufrufe", curry: "Platz 1 der Trendliste" });
    expect(recipes.find((r) => r.id === "feta-pasta")?.viral).toBe(true);
  });

  it("läuft höchstens einmal am Tag (außer erzwungen)", async () => {
    const db = await freshDb();
    const search = vi.fn(async () => CANDIDATES);
    await refreshViralFeed(db, deps(db, { search }), { now: NOW });
    const again = await refreshViralFeed(db, deps(db, { search }), { now: NOW });
    expect(again.skipped).toBe(true);
    expect(search).toHaveBeenCalledOnce();
    await refreshViralFeed(db, deps(db, { search }), { now: NOW, force: true });
    expect(search).toHaveBeenCalledTimes(2);
  });

  it("behält bei Fehlern den alten Feed und meldet den Grund", async () => {
    const db = await freshDb();
    await refreshViralFeed(db, deps(db), { now: NOW });
    const tomorrow = new Date(2026, 11, 11, 6);
    const failing = deps(db, {
      search: async () => {
        throw new AiError("netzwerk", "Die KI ist gerade nicht erreichbar.");
      },
    });
    const status = await refreshViralFeed(db, failing, { now: tomorrow });
    expect(status).toMatchObject({ ok: false, message: "Die KI ist gerade nicht erreichbar." });
    const feed = await currentFeed(db, await listRecipes(db), tomorrow);
    expect(feed.day).toBe("2026-12-10");
    expect(feed.lastRun).toMatchObject({ ok: false, ranOn: "2026-12-11" });
  });

  it("ohne KI oder mit veraltetem Feed: Ideen der Woche", async () => {
    const db = await freshDb();
    expect(await refreshViralFeed(db, deps(db, { search: null }), { now: NOW })).toMatchObject({ ok: false, skipped: true });
    await refreshViralFeed(db, deps(db), { now: NOW });
    const later = new Date(2026, 11, 20);
    const feed = await currentFeed(db, await listRecipes(db), later);
    expect(feed.kind).toBe("ideen");
    expect(feed.recipeIds).toHaveLength(WEEKLY_IDEAS);
    expect(feed.recipeIds).not.toContain("feta-pasta"); // importiertes Rezept, nicht aus der Sammlung
  });

  it("Ideen der Woche wechseln wöchentlich und sind innerhalb einer Woche stabil", () => {
    const monday = weeklyIdeas(RECIPES, new Date(2026, 11, 7));
    expect(weeklyIdeas(RECIPES, new Date(2026, 11, 13))).toEqual(monday);
    expect(weeklyIdeas(RECIPES, new Date(2026, 11, 14))).not.toEqual(monday);
    const kinds = new Set(monday.map((id) => RECIPES.find((r) => r.id === id)!.kind));
    expect(kinds.size).toBe(WEEKLY_IDEAS); // verschiedene Gerichtsarten
  });
});
