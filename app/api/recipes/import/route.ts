import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { PRODUCT_BY_ID } from "@/lib/mock/products";
import { RateLimiter } from "@/lib/net/rate-limit";
import { detectRecipeSource } from "@/lib/recipes/detect-source";
import { importRecipeFromUrl } from "@/lib/recipes/import-service";

export const runtime = "nodejs";

const Body = z.object({ url: z.string().trim().min(1).max(2000) });
const limiter = new RateLimiter(10, 60_000);

function error(status: number, message: string, headers?: HeadersInit) {
  return NextResponse.json({ ok: false, message }, { status, headers });
}

/** Gleiche Herkunft erzwingen (Schutz vor Cross-Site-Anfragen). */
function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // z. B. curl oder Server-zu-Server
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return error(403, "Anfrage von fremder Seite abgelehnt.");
  if (!req.headers.get("content-type")?.includes("application/json")) return error(415, "Erwartet JSON.");

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "lokal";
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

  const result = await importRecipeFromUrl(await getDb(), source.url.toString(), PRODUCT_BY_ID);
  if (!result.ok) return error(result.status, result.message);
  return NextResponse.json({
    ok: true,
    id: result.recipe.id,
    existing: result.existing,
    status: result.recipe.status,
    warnings: result.warnings,
  });
}
