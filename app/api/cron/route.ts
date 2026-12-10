import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { runDailyJobs } from "@/lib/feed/daily";
import { apiError } from "@/lib/net/api";

export const runtime = "nodejs";
// Websuche + Importe können einige Minuten dauern.
export const maxDuration = 300;

function authorized(req: NextRequest, secret: string): boolean {
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Täglicher Abruf (Angebote aller bekannten PLZ + Feed „Gerade viral“).
 * Aufruf z. B. per Cron: curl -H "Authorization: Bearer $CRON_SECRET" https://…/api/cron
 * `?force=1` ignoriert den Tages-Cache.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return apiError(503, "Cron ist nicht eingerichtet (CRON_SECRET fehlt).");
  if (!authorized(req, secret)) return apiError(401, "Nicht berechtigt.");
  const force = req.nextUrl.searchParams.get("force") === "1";
  const result = await runDailyJobs(await getDb(), { force });
  return NextResponse.json({ ok: true, ...result });
}
