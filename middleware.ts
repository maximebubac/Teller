import { NextResponse, type NextRequest } from "next/server";
import { configuredPassword, isPublicPath, safeNext, SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";

/** Passwortschutz: nur aktiv, wenn TELLER_PASSWORT gesetzt ist. */
export async function middleware(req: NextRequest) {
  const password = configuredPassword();
  if (!password) return NextResponse.next();
  const { pathname, search } = req.nextUrl;
  const signedIn = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value, password);
  // Schon angemeldet: Anmeldeseite überspringen
  if (pathname === "/anmelden" && signedIn) {
    const target = req.nextUrl.clone();
    target.pathname = safeNext(req.nextUrl.searchParams.get("weiter")).split("?")[0];
    target.search = "";
    return NextResponse.redirect(target);
  }
  if (signedIn || isPublicPath(pathname)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ ok: false, message: "Bitte zuerst anmelden." }, { status: 401 });
  }
  const login = req.nextUrl.clone();
  login.pathname = "/anmelden";
  login.search = `?weiter=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(login);
}

export const config = {
  // Statische Next-Dateien brauchen keinen Schutz
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
