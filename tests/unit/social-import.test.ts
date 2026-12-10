import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { afterAll, describe, expect, it, vi } from "vitest";
import { AiError } from "@/lib/ai/client";
import { createClaudeExtractor, type AiRecipe, type RecipeExtractor } from "@/lib/ai/recipe-extraction";
import { openDb, type Db } from "@/lib/db/client";
import { getRecipe } from "@/lib/db/recipes-repo";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";
import { applyRecipeEdit, confirmSuggestions, ingredientLine, splitLines } from "@/lib/recipes/edit";
import {
  buildSocialRecipe,
  canonicalSocialUrl,
  importSocialRecipe,
  titleFromCaption,
} from "@/lib/recipes/social-import";
import { fetchSocialPost, isPostUrl, OEmbedError, oembedEndpoint, type SocialPost } from "@/lib/social/oembed";
import { recipeSourceStatuses } from "@/lib/sources/registry";

const dirs: string[] = [];
async function freshDb(): Promise<Db> {
  const dir = mkdtempSync(join(tmpdir(), "teller-social-"));
  dirs.push(dir);
  return openDb(`file:${join(dir, "t.db")}`);
}
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const TIKTOK_URL = "https://www.tiktok.com/@nudelnmitnina/video/7300000000000000001";
const CAPTION = `Feta-Pasta in 15 Minuten 🍝🔥 Zutaten: 200g Feta, 400 g Kirschtomaten, Spaghetti, 2 Knoblauchzehen, Olivenöl.
Tomaten und Feta 20 Min backen, zerdrücken, Nudeln unterheben. #pasta #fetapasta #rezept`;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const AI_RESULT: AiRecipe = {
  isRecipe: true,
  title: "Feta-Pasta aus dem Ofen",
  servings: 2,
  servingsEstimated: true,
  minutes: 25,
  ingredients: [
    { line: "200 g Feta", estimated: false },
    { line: "400 g Kirschtomaten", estimated: false },
    { line: "250 g Spaghetti", estimated: true },
    { line: "2 Zehen Knoblauch", estimated: false },
    { line: "Olivenöl", estimated: false },
  ],
  steps: ["Tomaten und Feta 20 Minuten backen.", "Zerdrücken und die Nudeln unterheben."],
};

const POST: SocialPost = {
  platform: "tiktok",
  url: TIKTOK_URL,
  caption: CAPTION,
  creator: "@nudelnmitnina",
  creatorUrl: "https://www.tiktok.com/@nudelnmitnina",
  thumbnailUrl: "https://p16-sign.tiktokcdn.com/thumb.jpeg",
};

describe("oEmbed-Adapter", () => {
  it("akzeptiert nur Links auf einzelne Beiträge", () => {
    expect(isPostUrl("tiktok", new URL(TIKTOK_URL))).toBe(true);
    expect(isPostUrl("tiktok", new URL("https://vm.tiktok.com/ZMabc123/"))).toBe(true);
    expect(isPostUrl("tiktok", new URL("https://www.tiktok.com/@nudelnmitnina"))).toBe(false);
    expect(isPostUrl("tiktok", new URL("https://www.tiktok.com/tag/pasta"))).toBe(false);
    expect(isPostUrl("instagram", new URL("https://www.instagram.com/reel/C1a2B3c4D5e/"))).toBe(true);
    expect(isPostUrl("instagram", new URL("https://www.instagram.com/p/C1a2B3c4D5e/"))).toBe(true);
    expect(isPostUrl("instagram", new URL("https://www.instagram.com/explore/tags/pasta/"))).toBe(false);
  });

  it("baut die offiziellen Endpunkte; Instagram nur mit Meta-Token", () => {
    expect(oembedEndpoint("tiktok", TIKTOK_URL)).toBe(`https://www.tiktok.com/oembed?url=${encodeURIComponent(TIKTOK_URL)}`);
    expect(() => oembedEndpoint("instagram", "https://www.instagram.com/p/abc", {})).toThrow(OEmbedError);
    const url = new URL(oembedEndpoint("instagram", "https://www.instagram.com/p/abc", { META_OEMBED_TOKEN: "123|abc" }));
    expect(url.origin + url.pathname).toBe("https://graph.facebook.com/v25.0/instagram_oembed");
    expect(url.searchParams.get("access_token")).toBe("123|abc");
  });

  it("liest Beschreibung, Creator-Handle und Vorschaubild aus der TikTok-Antwort", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        version: "1.0",
        type: "video",
        title: CAPTION,
        author_url: "https://www.tiktok.com/@nudelnmitnina",
        author_name: "Nina kocht",
        thumbnail_url: "https://p16-sign.tiktokcdn.com/thumb.jpeg",
        provider_name: "TikTok",
        html: "<blockquote>…</blockquote>",
      }),
    );
    const post = await fetchSocialPost("tiktok", TIKTOK_URL, { fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(post).toMatchObject({ caption: CAPTION, creator: "@nudelnmitnina", thumbnailUrl: POST.thumbnailUrl });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("verträgt fehlende oder kaputte Felder (Meta entfernt gelegentlich Felder)", async () => {
    const fetchImpl = async () => jsonResponse({ html: "<blockquote/>", thumbnail_url: "javascript:alert(1)", author_name: "kochliebe" });
    const post = await fetchSocialPost("instagram", "https://www.instagram.com/reel/abc", {
      fetchImpl: fetchImpl as unknown as typeof fetch,
      env: { META_OEMBED_TOKEN: "1|2" },
    });
    expect(post).toMatchObject({ caption: null, creator: "@kochliebe", thumbnailUrl: null });
  });

  it("übersetzt HTTP-Fehler in verständliche Meldungen", async () => {
    const notFound = async () => jsonResponse({ error: "x" }, 404);
    await expect(fetchSocialPost("tiktok", TIKTOK_URL, { fetchImpl: notFound as unknown as typeof fetch })).rejects.toMatchObject({
      code: "nicht-gefunden",
    });
    const offline = async () => {
      throw new TypeError("fetch failed");
    };
    await expect(fetchSocialPost("tiktok", TIKTOK_URL, { fetchImpl: offline as unknown as typeof fetch })).rejects.toMatchObject({
      code: "netzwerk",
    });
  });
});

describe("Social-Rezept bauen", () => {
  it("entfernt Tracking-Parameter aus Social-Links", () => {
    expect(canonicalSocialUrl("https://www.instagram.com/reel/C1a2B3/?igsh=abc123")).toBe("https://www.instagram.com/reel/C1a2B3");
    expect(canonicalSocialUrl(`${TIKTOK_URL}?is_from_webapp=1&sender_device=pc`)).toBe(TIKTOK_URL);
    expect(canonicalSocialUrl("https://m.tiktok.com/@a/video/1")).toBe("https://www.tiktok.com/@a/video/1");
  });

  it("nimmt die erste sinnvolle Zeile ohne Emojis und Hashtags als Titel", () => {
    expect(titleFromCaption(CAPTION)).toBe("Feta-Pasta in 15 Minuten");
    expect(titleFromCaption("🔥🔥 #viral #food")).toBeNull();
    expect(titleFromCaption(null)).toBeNull();
  });

  it("markiert vorgeschlagene Mengen und lässt das Rezept bis zur Bestätigung unvollständig", () => {
    const { recipe, warnings } = buildSocialRecipe({ post: POST, caption: CAPTION, ai: AI_RESULT }, CATALOG_BY_ID);
    expect(recipe.source).toMatchObject({ kind: "tiktok", name: "TikTok", creator: "@nudelnmitnina", url: TIKTOK_URL });
    expect(recipe.title).toBe("Feta-Pasta aus dem Ofen");
    expect(recipe.servings).toBe(2);
    expect(recipe.minutes).toBe(25);
    const spaghetti = recipe.ingredients.find((i) => i.name === "Spaghetti");
    expect(spaghetti?.qtySuggested).toBe(true);
    expect(spaghetti?.productId).toBeDefined();
    expect(recipe.ingredients.find((i) => i.name === "Feta")?.qtySuggested).toBeUndefined();
    expect(recipe.status).toBe("unvollstaendig");
    expect(warnings.join(" ")).toMatch(/1 Menge ist ein Vorschlag/);
    expect(warnings.join(" ")).toMatch(/Portionen nicht angegeben – 2 geschätzt/);
    expect(recipe.diet).toEqual(["vegetarisch"]);
    expect(recipe.kind).toBe("pasta");

    const confirmed = confirmSuggestions(recipe);
    expect(confirmed.ingredients.some((i) => i.qtySuggested)).toBe(false);
    expect(confirmed.status).toBe("vollstaendig");
  });

  it("ohne KI: Titel aus der Beschreibung, keine Zutaten, unvollständig", () => {
    const { recipe } = buildSocialRecipe({ post: POST, caption: CAPTION, ai: null }, CATALOG_BY_ID);
    expect(recipe.title).toBe("Feta-Pasta in 15 Minuten");
    expect(recipe.ingredients).toEqual([]);
    expect(recipe.status).toBe("unvollstaendig");
    expect(recipe.caption).toBe(CAPTION);
  });
});

describe("Social-Import (Datenbank)", () => {
  const fetchPost = async () => POST;

  it("speichert das Rezept und findet es beim zweiten Import wieder", async () => {
    const db = await freshDb();
    const extractor = vi.fn<RecipeExtractor>(async () => AI_RESULT);
    const first = await importSocialRecipe(db, { platform: "tiktok", url: `${TIKTOK_URL}?lang=de` }, CATALOG_BY_ID, { fetchPost, extractor });
    expect(first.ok && first.existing).toBe(false);
    if (!first.ok) throw new Error(first.message);
    const stored = await getRecipe(db, first.recipe.id);
    expect(stored?.ingredients.find((i) => i.name === "Spaghetti")?.qtySuggested).toBe(true);
    expect(stored?.caption).toBe(CAPTION);
    expect(extractor).toHaveBeenCalledWith({ caption: CAPTION, platform: "tiktok", creator: "@nudelnmitnina" });

    const second = await importSocialRecipe(db, { platform: "tiktok", url: TIKTOK_URL }, CATALOG_BY_ID, { fetchPost, extractor });
    expect(second.ok && second.existing).toBe(true);
    expect(extractor).toHaveBeenCalledOnce();
  });

  it("ohne KI-Schlüssel wird trotzdem gespeichert – mit Hinweis", async () => {
    const db = await freshDb();
    const result = await importSocialRecipe(db, { platform: "tiktok", url: TIKTOK_URL }, CATALOG_BY_ID, { fetchPost, extractor: null });
    if (!result.ok) throw new Error(result.message);
    expect(result.recipe.status).toBe("unvollstaendig");
    expect(result.warnings.join(" ")).toMatch(/Ohne KI-Schlüssel/);
  });

  it("KI-Fehler bricht den Import nicht ab", async () => {
    const db = await freshDb();
    const extractor: RecipeExtractor = async () => {
      throw new AiError("netzwerk", "Die KI ist gerade nicht erreichbar.");
    };
    const result = await importSocialRecipe(db, { platform: "tiktok", url: TIKTOK_URL }, CATALOG_BY_ID, { fetchPost, extractor });
    if (!result.ok) throw new Error(result.message);
    expect(result.warnings[0]).toMatch(/nicht erreichbar.*selbst ergänzen/);
  });

  it("lehnt Beiträge ohne Rezept ab", async () => {
    const db = await freshDb();
    const extractor: RecipeExtractor = async () => ({ ...AI_RESULT, isRecipe: false, ingredients: [], steps: [] });
    const result = await importSocialRecipe(db, { platform: "tiktok", url: TIKTOK_URL }, CATALOG_BY_ID, { fetchPost, extractor });
    expect(result).toMatchObject({ ok: false, status: 422 });
  });

  it("Instagram ohne Token: mit eingefügter Beschreibung geht es trotzdem", async () => {
    const db = await freshDb();
    const failing = async () => {
      throw new OEmbedError("kein-token", "Instagram-Import ist nicht eingerichtet (Meta-App-Token fehlt).");
    };
    const url = "https://www.instagram.com/reel/C1a2B3c4D5e/";
    const without = await importSocialRecipe(db, { platform: "instagram", url }, CATALOG_BY_ID, { fetchPost: failing, extractor: null });
    expect(without).toMatchObject({ ok: false, status: 422 });

    const withCaption = await importSocialRecipe(db, { platform: "instagram", url, caption: CAPTION }, CATALOG_BY_ID, {
      fetchPost: failing,
      extractor: async () => AI_RESULT,
    });
    if (!withCaption.ok) throw new Error(withCaption.message);
    expect(withCaption.recipe.source).toMatchObject({ kind: "instagram", url: "https://www.instagram.com/reel/C1a2B3c4D5e" });
    expect(withCaption.warnings[0]).toMatch(/Creator und Vorschaubild fehlen/);
  });
});

describe("Rezept ergänzen", () => {
  it("zerlegt Textfelder in Zeilen ohne Aufzählungszeichen", () => {
    expect(splitLines("- 200 g Feta\n\n• 1 Zwiebel\n2) Nudeln kochen\n  ")).toEqual(["200 g Feta", "1 Zwiebel", "Nudeln kochen"]);
  });

  it("zeigt vorgeschlagene Mengen als bearbeitbare Zeile", () => {
    const { recipe } = buildSocialRecipe({ post: POST, caption: CAPTION, ai: AI_RESULT }, CATALOG_BY_ID);
    expect(recipe.ingredients.map(ingredientLine)).toContain("250 g Spaghetti");
  });

  it("liest Zeilen neu ein und berechnet den Status", () => {
    const { recipe } = buildSocialRecipe({ post: POST, caption: CAPTION, ai: null }, CATALOG_BY_ID);
    const edited = applyRecipeEdit(
      recipe,
      { title: "Feta-Pasta", servings: 2, minutes: 25, ingredients: ["200 g Feta", "250 g Spaghetti"], steps: ["Backen.", "Mischen."] },
      CATALOG_BY_ID,
    );
    expect(edited.status).toBe("vollstaendig");
    expect(edited.ingredients.every((i) => i.productId)).toBe(true);
    expect(edited.id).toBe(recipe.id);
    expect(edited.shortTitle).toBe("Feta-Pasta");
  });
});

describe("Rezeptquellen", () => {
  it("sind einzeln abschaltbar und nennen fehlende Voraussetzungen", () => {
    const none = recipeSourceStatuses({});
    expect(none.map((s) => [s.id, s.ready])).toEqual([
      ["web", true],
      ["tiktok", true],
      ["instagram", false],
      ["aiSearch", false],
    ]);
    const full = recipeSourceStatuses({ ANTHROPIC_API_KEY: "x", META_OEMBED_TOKEN: "1|2", RECIPE_SOURCES: "web, aiSearch" });
    expect(full.filter((s) => s.ready).map((s) => s.id)).toEqual(["web", "aiSearch"]);
    expect(full.find((s) => s.id === "tiktok")?.note).toBe("ausgeschaltet");
  });
});

describe("KI-Extraktion (nachgebildete API)", () => {
  function fakeClient(reply: (body: Record<string, unknown>) => unknown, capture: { headers?: Headers; body?: Record<string, unknown> }) {
    return new Anthropic({
      apiKey: "test-key",
      maxRetries: 0,
      fetch: (async (_url: RequestInfo | URL, init?: RequestInit) => {
        capture.headers = new Headers(init?.headers);
        capture.body = JSON.parse(String(init?.body));
        return jsonResponse(reply(capture.body!));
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

  it("schickt Structured Outputs, Ersatzmodell und die Beschreibung als Daten", async () => {
    const capture: { headers?: Headers; body?: Record<string, unknown> } = {};
    const client = fakeClient(() => message(JSON.stringify(AI_RESULT)), capture);
    const result = await createClaudeExtractor(client, "test-model")({ caption: CAPTION, platform: "tiktok", creator: "@nina" });

    expect(result.title).toBe("Feta-Pasta aus dem Ofen");
    expect(result.ingredients[2]).toEqual({ line: "250 g Spaghetti", estimated: true });
    expect(capture.headers?.get("anthropic-beta")).toContain("server-side-fallback-2026-07-01");
    const body = capture.body!;
    expect(body.model).toBe("test-model");
    expect(body.fallbacks).toBe("default");
    expect(body.output_config).toMatchObject({ effort: "low", format: { type: "json_schema" } });
    const content = (body.messages as { content: string }[])[0].content;
    expect(content).toContain("<beschreibung>");
    expect(content).toContain("Creator: @nina");
  });

  it("meldet Ablehnungen und kaputte Antworten als AiError", async () => {
    const refused = fakeClient(() => message("", "refusal"), {});
    await expect(createClaudeExtractor(refused, "m")({ caption: CAPTION, platform: "tiktok" })).rejects.toMatchObject({ code: "abgelehnt" });

    const broken = fakeClient(() => message(JSON.stringify({ ...AI_RESULT, servings: 0 })), {});
    await expect(createClaudeExtractor(broken, "m")({ caption: CAPTION, platform: "tiktok" })).rejects.toBeInstanceOf(AiError);
  });
});

describe("Teilen und Feed-Texte", () => {
  it("findet den Link im geteilten Text", async () => {
    const { linkFromShare } = await import("@/lib/recipes/shared-link");
    expect(linkFromShare({ text: "Schau mal! https://vm.tiktok.com/ZMabc123/ 😍" })).toBe("https://vm.tiktok.com/ZMabc123/");
    expect(linkFromShare({ url: "https://www.instagram.com/reel/abc/", text: "egal" })).toBe("https://www.instagram.com/reel/abc/");
    expect(linkFromShare({ title: "Rezept (https://www.chefkoch.de/rezepte/1/x.html)." })).toBe("https://www.chefkoch.de/rezepte/1/x.html");
    expect(linkFromShare({ text: "kein Link" })).toBeNull();
  });

  it("nennt die Läden je Einkaufsmodus", async () => {
    const { storesText } = await import("@/lib/planner/evaluate");
    const base = { recipeId: "x", totalCents: 0, perPortionCents: 0, hasOffer: false, offerCount: 0, estimated: false, missingCount: 0, unmatchedCount: 0 };
    const ing = (store?: "lidl" | "aldi" | "rewe") => ({ cents: 1, store, isOffer: false, estimated: false, pantry: false, unavailable: false, unmatched: false });
    expect(storesText({ ...base, ingredients: [ing("lidl")] }, "edeka")).toBe("bei Edeka");
    expect(storesText({ ...base, ingredients: [ing("lidl"), ing("aldi"), ing("lidl")] }, "alle")).toBe("bei Lidl + Aldi");
    expect(storesText({ ...base, ingredients: [ing("lidl"), ing("aldi"), ing("rewe")] }, "alle")).toBe("in 3 Läden");
    expect(storesText({ ...base, ingredients: [ing()] }, "alle")).toBeNull();
  });
});
