import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AiError } from "@/lib/ai/client";
import { recipeExtractor } from "@/lib/ai/availability";
import { getDb } from "@/lib/db/client";
import { deleteImportedRecipe, getRecipe, updateImportedRecipe } from "@/lib/db/recipes-repo";
import { apiError, clientIp, guardJsonWrite, isSameOrigin } from "@/lib/net/api";
import { RateLimiter } from "@/lib/net/rate-limit";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";
import { applyRecipeEdit, completeStatus, confirmSuggestions, RecipeEditSchema } from "@/lib/recipes/edit";
import { ingredientsFromAi } from "@/lib/recipes/social-import";

export const runtime = "nodejs";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("bearbeiten"), recipe: RecipeEditSchema }),
  z.object({ action: z.literal("bestaetigen") }),
  z.object({ action: z.literal("auslesen"), caption: z.string().trim().min(10, "Die Beschreibung ist zu kurz.").max(10_000) }),
]);

const aiLimiter = new RateLimiter(5, 60_000);

/** Importiertes Rezept ergänzen, Mengenvorschläge bestätigen oder aus einer Beschreibung neu auslesen. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = guardJsonWrite(req);
  if (guard) return guard;
  const { id } = await params;
  const db = await getDb();
  const recipe = await getRecipe(db, id);
  if (!recipe || !recipe.imported) return apiError(404, "Rezept nicht gefunden.");

  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return apiError(400, body.error.issues[0]?.message ?? "Ungültige Angaben.");

  let next = recipe;
  if (body.data.action === "bearbeiten") {
    next = applyRecipeEdit(recipe, body.data.recipe, CATALOG_BY_ID);
  } else if (body.data.action === "bestaetigen") {
    next = confirmSuggestions(recipe);
  } else {
    const extractor = recipeExtractor();
    if (!extractor) return apiError(422, "Für das Auslesen ist kein KI-Schlüssel hinterlegt.");
    const ip = clientIp(req);
    if (!aiLimiter.take(ip)) return apiError(429, "Bitte kurz warten und erneut versuchen.", { "retry-after": String(aiLimiter.retryAfter(ip)) });
    if (recipe.source.kind !== "tiktok" && recipe.source.kind !== "instagram") {
      return apiError(422, "Nur Rezepte aus TikTok oder Instagram können aus einer Beschreibung gelesen werden.");
    }
    const platform = recipe.source.kind;
    try {
      const ai = await extractor({ caption: body.data.caption, platform, creator: recipe.source.creator });
      if (!ai.isRecipe) return apiError(422, "In dieser Beschreibung wurde kein Rezept gefunden.");
      next = {
        ...recipe,
        caption: body.data.caption,
        servings: ai.servings,
        minutes: ai.minutes ?? recipe.minutes,
        ingredients: ingredientsFromAi(ai, CATALOG_BY_ID),
        steps: ai.steps.length > 0 ? ai.steps : recipe.steps,
      };
      next.status = completeStatus(next);
    } catch (error) {
      if (error instanceof AiError) return apiError(error.code === "ueberlastet" ? 429 : 502, error.message);
      throw error;
    }
  }

  await updateImportedRecipe(db, next);
  return NextResponse.json({ ok: true, status: next.status });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(req)) return apiError(403, "Anfrage von fremder Seite abgelehnt.");
  const { id } = await params;
  const deleted = await deleteImportedRecipe(await getDb(), id);
  if (!deleted) return apiError(404, "Rezept nicht gefunden.");
  return NextResponse.json({ ok: true });
}
