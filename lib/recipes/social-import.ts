import { createHash } from "node:crypto";
import type { Ingredient, Recipe } from "@/lib/core/types";
import type { Db } from "@/lib/db/client";
import { findImportedBySourceUrl, saveRecipe } from "@/lib/db/recipes-repo";
import type { AiRecipe, CaptionInput, RecipeExtractor } from "@/lib/ai/recipe-extraction";
import { MAX_CAPTION_CHARS } from "@/lib/ai/recipe-extraction";
import { fetchSocialPost, OEmbedError, type SocialPlatform, type SocialPost } from "@/lib/social/oembed";
import { DEFAULT_SERVINGS, recipeIdFor, shortTitleFor } from "./build";
import { inferDiet, inferKind } from "./classify";
import { completeStatus } from "./edit";
import { parseIngredient } from "./ingredient-parser";
import { normalizeIngredient, type ProductLookup } from "./normalize";

/**
 * Social-Import: TikTok-/Instagram-Link → offizielles oEmbed (Titel, Creator, Vorschaubild)
 * → KI liest Zutaten, Schritte und Portionen aus der Beschreibung → Rezept.
 *
 * Fehlt etwas (keine Beschreibung, kein KI-Schlüssel, keine Schritte, vorgeschlagene Mengen),
 * wird das Rezept trotzdem gespeichert – als „unvollständig“, damit der Nutzer es ergänzen kann.
 */

export const PLATFORM_NAME: Record<SocialPlatform, string> = { tiktok: "TikTok", instagram: "Instagram" };

export interface SocialImportDeps {
  fetchPost?: (platform: SocialPlatform, url: string) => Promise<SocialPost>;
  /** null = keine KI verfügbar (kein Schlüssel oder abgeschaltet) */
  extractor: RecipeExtractor | null;
}

export type SocialImportResult =
  | { ok: true; recipe: Recipe; warnings: string[]; existing: boolean }
  | { ok: false; status: number; message: string };

/** Social-Links ohne Tracking-Parameter (?igsh=…, ?is_from_webapp=…); Beiträge sind über den Pfad eindeutig. */
export function canonicalSocialUrl(input: string): string {
  const url = new URL(input);
  url.hash = "";
  url.search = "";
  url.hostname = url.hostname.toLowerCase().replace(/^(m\.)/, "www.");
  if (url.hostname === "tiktok.com" || url.hostname === "instagram.com") url.hostname = `www.${url.hostname}`;
  url.protocol = "https:";
  return url.toString().replace(/\/$/, "");
}

const HASHTAG = /(^|\s)#[\p{L}\p{N}_]+/gu;
const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu;

/** Erste sinnvolle Zeile der Beschreibung als Titel (ohne Hashtags und Emojis). */
export function titleFromCaption(caption: string | null): string | null {
  if (!caption) return null;
  for (const line of caption.split(/\n|(?<=[.!?])\s|\p{Extended_Pictographic}+/u)) {
    const clean = line.replace(HASHTAG, " ").replace(EMOJI, "").replace(/\s+/g, " ").trim();
    if (clean.length >= 4) return clean.length > 80 ? `${clean.slice(0, 78).trimEnd()}…` : clean;
  }
  return null;
}

/** Gedämpfte, stabile Vorschaufarbe je Link */
export function tintFor(url: string): string {
  const palette = ["#3A2B23", "#2A2B36", "#22302A", "#33262E", "#2B3033", "#35301F"];
  const n = parseInt(createHash("sha256").update(url).digest("hex").slice(0, 6), 16);
  return palette[n % palette.length];
}

/** Zutatenzeilen der KI → planbare Zutaten; vorgeschlagene Mengen werden markiert. */
export function ingredientsFromAi(ai: AiRecipe, products: ProductLookup): Ingredient[] {
  return ai.ingredients.map(({ line, estimated }) => {
    const ing = normalizeIngredient(parseIngredient(line), products);
    if (estimated && ing.amount !== null) ing.qtySuggested = true;
    return ing;
  });
}

export interface SocialDraft {
  post: Pick<SocialPost, "platform" | "url" | "creator" | "thumbnailUrl">;
  caption: string | null;
  ai: AiRecipe | null;
}

/** Baut das Rezept aus oEmbed-Daten und (falls vorhanden) dem KI-Ergebnis. */
export function buildSocialRecipe(draft: SocialDraft, products: ProductLookup): { recipe: Recipe; warnings: string[] } {
  const { post, caption, ai } = draft;
  const platformName = PLATFORM_NAME[post.platform];
  const warnings: string[] = [];
  const ingredients = ai ? ingredientsFromAi(ai, products) : [];
  const steps = ai?.steps ?? [];
  const title =
    ai?.title || titleFromCaption(caption) || (post.creator ? `${platformName}-Rezept von ${post.creator}` : `${platformName}-Rezept`);

  if (ai) {
    const suggested = ingredients.filter((i) => i.qtySuggested).length;
    if (suggested > 0) {
      warnings.push(
        `${suggested} ${suggested === 1 ? "Menge ist ein Vorschlag" : "Mengen sind Vorschläge"} – bitte prüfen und bestätigen.`,
      );
    }
    if (ai.servingsEstimated) warnings.push(`Portionen nicht angegeben – ${ai.servings} geschätzt.`);
    if (ingredients.length === 0) warnings.push("In der Beschreibung stehen keine Zutaten – bitte ergänzen.");
    if (steps.length === 0) warnings.push("In der Beschreibung steht keine Zubereitung – bitte ergänzen oder im Video nachsehen.");
    const unmatched = ingredients.filter((i) => !i.pantry && !i.productId).length;
    if (unmatched > 0) warnings.push(`${unmatched} ${unmatched === 1 ? "Zutat hat" : "Zutaten haben"} noch keinen Preis.`);
  }

  const recipe: Recipe = {
    id: recipeIdFor(title, post.url),
    title,
    shortTitle: shortTitleFor(title),
    minutes: ai?.minutes ?? 0,
    servings: ai?.servings ?? DEFAULT_SERVINGS,
    diet: inferDiet(ingredients),
    kind: inferKind(title),
    source: { kind: post.platform, name: platformName, url: post.url },
    tint: tintFor(post.url),
    imported: true,
    ingredients,
    steps,
  };
  if (post.creator) recipe.source.creator = post.creator;
  if (post.thumbnailUrl) recipe.imageUrl = post.thumbnailUrl;
  if (caption) recipe.caption = caption.slice(0, MAX_CAPTION_CHARS);
  recipe.status = completeStatus(recipe);
  return { recipe, warnings };
}

/** Link → oEmbed → KI → Datenbank. */
export async function importSocialRecipe(
  db: Db,
  input: { platform: SocialPlatform; url: string; caption?: string },
  products: ProductLookup,
  deps: SocialImportDeps,
): Promise<SocialImportResult> {
  let canonical: string;
  try {
    canonical = canonicalSocialUrl(input.url);
  } catch {
    return { ok: false, status: 400, message: "Das ist kein gültiger Link." };
  }
  const existing = await findImportedBySourceUrl(db, canonical);
  if (existing) return { ok: true, recipe: existing, warnings: [], existing: true };

  const userCaption = input.caption?.trim() || null;
  const fetchPost = deps.fetchPost ?? ((platform, url) => fetchSocialPost(platform, url));
  const warnings: string[] = [];

  let post: SocialPost;
  try {
    post = await fetchPost(input.platform, canonical);
  } catch (error) {
    if (!(error instanceof OEmbedError)) throw error;
    // Mit selbst eingefügter Beschreibung geht es auch ohne oEmbed (z. B. Instagram ohne Meta-Token).
    if (!userCaption || error.code === "nicht-erlaubt" || error.code === "nicht-gefunden") {
      const status = error.code === "nicht-erlaubt" ? 400 : error.code === "nicht-gefunden" ? 404 : error.code === "kein-token" ? 422 : 502;
      return { ok: false, status, message: error.message };
    }
    warnings.push(`${error.message} Creator und Vorschaubild fehlen daher.`);
    post = { platform: input.platform, url: canonical, caption: null, creator: null, creatorUrl: null, thumbnailUrl: null };
  }

  const caption = userCaption ?? post.caption;
  let ai: AiRecipe | null = null;
  if (!caption) {
    warnings.push("Der Beitrag hat keine Beschreibung – Zutaten und Zubereitung bitte selbst ergänzen.");
  } else if (!deps.extractor) {
    warnings.push("Ohne KI-Schlüssel werden Zutaten nicht automatisch ausgelesen – bitte selbst ergänzen.");
  } else {
    try {
      ai = await deps.extractor({ caption, platform: input.platform, creator: post.creator } satisfies CaptionInput);
    } catch (error) {
      warnings.push(`${error instanceof Error ? error.message : "Die KI-Auswertung ist fehlgeschlagen."} Bitte selbst ergänzen.`);
    }
  }
  if (ai && !ai.isRecipe) {
    return { ok: false, status: 422, message: "In diesem Beitrag wurde kein Rezept gefunden." };
  }

  const built = buildSocialRecipe({ post, caption, ai }, products);
  await saveRecipe(db, built.recipe);
  return { ok: true, recipe: built.recipe, warnings: [...warnings, ...built.warnings], existing: false };
}
