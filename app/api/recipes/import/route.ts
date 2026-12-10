import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { apiError as error, clientIp, guardJsonWrite } from "@/lib/net/api";
import { RateLimiter } from "@/lib/net/rate-limit";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";
import { detectRecipeSource } from "@/lib/recipes/detect-source";
import { importRecipeFromUrl } from "@/lib/recipes/import-service";

export const runtime = "nodejs";

const Body = z.object({ url: z.string().trim().min(1).max(2000) });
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
  if (source.kind !== "web") {
    // TODO(Etappe 5): TikTok/Instagram über oEmbed + KI-Extraktion.
    return error(422, `${source.kind === "tiktok" ? "TikTok" : "Instagram"}-Links werden ab Etappe 5 unterstützt.`);
  }

  const result = await importRecipeFromUrl(await getDb(), source.url.toString(), CATALOG_BY_ID);
  if (!result.ok) return error(result.status, result.message);
  return NextResponse.json({
    ok: true,
    id: result.recipe.id,
    existing: result.existing,
    status: result.recipe.status,
    warnings: result.warnings,
  });
}
