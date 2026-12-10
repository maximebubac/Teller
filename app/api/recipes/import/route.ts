import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recipeExtractor } from "@/lib/ai/availability";
import { getDb } from "@/lib/db/client";
import { apiError as error, clientIp, guardJsonWrite } from "@/lib/net/api";
import { RateLimiter } from "@/lib/net/rate-limit";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";
import { detectRecipeSource } from "@/lib/recipes/detect-source";
import { importRecipeFromUrl } from "@/lib/recipes/import-service";
import { importSocialRecipe, PLATFORM_NAME } from "@/lib/recipes/social-import";
import { isSourceReady } from "@/lib/sources/registry";

export const runtime = "nodejs";

const Body = z.object({
  url: z.string().trim().min(1).max(2000),
  /** Optional: selbst eingefügte Beschreibung des Videos (wenn oEmbed keine liefert) */
  caption: z.string().max(10_000).optional(),
});
const limiter = new RateLimiter(10, 60_000);

export async function POST(req: NextRequest) {
  const guard = guardJsonWrite(req);
  if (guard) return guard;

  const ip = clientIp(req);
  if (!limiter.take(ip)) {
    return error(429, "Zu viele Importe in kurzer Zeit. Bitte gleich noch einmal versuchen.", {
      "retry-after": String(limiter.retryAfter(ip)),
    });
  }

  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "Bitte einen Link angeben.");

  const source = detectRecipeSource(body.data.url);
  if (!source.ok) return error(400, "Das sieht nicht nach einem Link aus.");

  const db = await getDb();
  if (source.kind === "web") {
    if (!isSourceReady("web")) return error(403, "Der Import von Rezeptseiten ist ausgeschaltet.");
    const result = await importRecipeFromUrl(db, source.url.toString(), CATALOG_BY_ID);
    if (!result.ok) return error(result.status, result.message);
    return NextResponse.json({
      ok: true,
      id: result.recipe.id,
      existing: result.existing,
      status: result.recipe.status,
      warnings: result.warnings,
    });
  }

  // Instagram ohne Meta-Token geht nur mit selbst eingefügter Beschreibung.
  const caption = body.data.caption?.trim() || undefined;
  if (!isSourceReady(source.kind) && !(source.kind === "instagram" && caption)) {
    return error(
      422,
      source.kind === "instagram"
        ? "Instagram-Import ist nicht eingerichtet. Füge die Beschreibung des Beitrags selbst ein."
        : `${PLATFORM_NAME[source.kind]}-Import ist ausgeschaltet.`,
    );
  }

  const result = await importSocialRecipe(
    db,
    { platform: source.kind, url: source.url.toString(), caption },
    CATALOG_BY_ID,
    { extractor: recipeExtractor() },
  );
  if (!result.ok) return error(result.status, result.message);
  return NextResponse.json({
    ok: true,
    id: result.recipe.id,
    existing: result.existing,
    status: result.recipe.status,
    warnings: result.warnings,
  });
}
