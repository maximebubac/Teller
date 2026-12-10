import { NextResponse, type NextRequest } from "next/server";

/** Fehlerantwort im einheitlichen Format { ok: false, message } */
export function apiError(status: number, message: string, headers?: HeadersInit) {
  return NextResponse.json({ ok: false, message }, { status, headers });
}

/** Gleiche Herkunft erzwingen (Schutz vor Cross-Site-Anfragen). Ohne Origin: z. B. curl. */
export function isSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

/** Prüft Herkunft und JSON-Typ; liefert eine Fehlerantwort oder null. */
export function guardJsonWrite(req: NextRequest): NextResponse | null {
  if (!isSameOrigin(req)) return apiError(403, "Anfrage von fremder Seite abgelehnt.");
  if (!req.headers.get("content-type")?.includes("application/json")) return apiError(415, "Erwartet JSON.");
  return null;
}

export function clientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "lokal";
}
