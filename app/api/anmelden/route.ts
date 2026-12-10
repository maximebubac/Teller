import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { configuredPassword, createSessionToken, passwordMatches, SESSION_COOKIE, SESSION_DAYS } from "@/lib/auth/session";
import { apiError, clientIp, guardJsonWrite } from "@/lib/net/api";
import { RateLimiter } from "@/lib/net/rate-limit";

export const runtime = "nodejs";

// Gegen Durchprobieren: 5 Versuche je 15 Minuten und Adresse
const limiter = new RateLimiter(5, 15 * 60_000);
const Body = z.object({ passwort: z.string().max(200) });

function sessionCookie(req: NextRequest, value: string, maxAge: number) {
  return {
    name: SESSION_COOKIE,
    value,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https",
    path: "/",
    maxAge,
  };
}

/** Anmelden */
export async function POST(req: NextRequest) {
  const guard = guardJsonWrite(req);
  if (guard) return guard;
  const password = configuredPassword();
  if (!password) return NextResponse.json({ ok: true });
  const ip = clientIp(req);
  if (!limiter.take(ip)) {
    return apiError(429, "Zu viele Versuche. Bitte in ein paar Minuten erneut.", { "retry-after": String(limiter.retryAfter(ip)) });
  }
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success || !(await passwordMatches(body.data.passwort, password))) return apiError(401, "Das Passwort stimmt nicht.");
  const res = NextResponse.json({ ok: true });
  res.cookies.set(sessionCookie(req, await createSessionToken(password), SESSION_DAYS * 86_400));
  return res;
}

/** Abmelden */
export async function DELETE(req: NextRequest) {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(sessionCookie(req, "", 0));
  return res;
}
