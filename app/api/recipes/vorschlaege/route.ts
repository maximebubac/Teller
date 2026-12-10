import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AiError } from "@/lib/ai/client";
import { AiSuggestionSchema, recipeSuggester } from "@/lib/ai/suggestions";
import { STORE_IDS } from "@/lib/core/stores";
import { PLZ_COOKIE, sanitizePlz } from "@/lib/data/app-data";
import { getDb } from "@/lib/db/client";
import { apiError, clientIp, guardJsonWrite } from "@/lib/net/api";
import { RateLimiter } from "@/lib/net/rate-limit";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";
import { saveSuggestion, suggestRecipes } from "@/lib/recipes/suggestion-service";

export const runtime = "nodejs";
export const maxDuration = 150;

const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("vorschlagen"),
    persons: z.number().int().min(1).max(8),
    diet: z.enum(["alles", "vegetarisch", "vegan"]),
    exclusions: z.array(z.string().trim().min(2).max(40)).max(20),
    stores: z.array(z.enum(STORE_IDS)).min(1).max(STORE_IDS.length),
  }),
  z.object({ action: z.literal("uebernehmen"), suggestion: AiSuggestionSchema }),
]);

// Jeder Vorschlag kostet einen KI-Aufruf – daher knapp bemessen.
const aiLimiter = new RateLimiter(3, 60_000);

/** „5 Rezepte zu den Angeboten vorschlagen“ und einen Vorschlag in „Meine Rezepte“ übernehmen. */
export async function POST(req: NextRequest) {
  const guard = guardJsonWrite(req);
  if (guard) return guard;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return apiError(400, "Ungültige Angaben.");
  const db = await getDb();

  if (body.data.action === "uebernehmen") {
    const { recipe, existing } = await saveSuggestion(db, body.data.suggestion, CATALOG_BY_ID);
    return NextResponse.json({ ok: true, id: recipe.id, existing });
  }

  const suggester = recipeSuggester();
  if (!suggester) return apiError(422, "Für Rezeptvorschläge ist kein KI-Schlüssel hinterlegt.");
  const ip = clientIp(req);
  if (!aiLimiter.take(ip)) {
    return apiError(429, "Bitte eine Minute warten und dann erneut versuchen.", { "retry-after": String(aiLimiter.retryAfter(ip)) });
  }

  const { persons, diet, exclusions, stores } = body.data;
  const plz = sanitizePlz(req.cookies.get(PLZ_COOKIE)?.value);
  try {
    const result = await suggestRecipes(db, { plz, persons, diet, exclusions, stores }, suggester, CATALOG_BY_ID);
    if (result.previews.length === 0) {
      return apiError(502, "Die KI hat keine passenden Rezepte geliefert. Bitte erneut versuchen.");
    }
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof AiError) return apiError(error.code === "ueberlastet" ? 429 : 502, error.message);
    throw error;
  }
}
