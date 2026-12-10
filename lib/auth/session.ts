/**
 * Passwortschutz (optional, über TELLER_PASSWORT).
 *
 * Nach der Anmeldung bekommt das Gerät ein Cookie „Ablaufzeit.Signatur“ (HMAC-SHA256). Der Schlüssel
 * wird aus dem Passwort abgeleitet – ein neues Passwort meldet also alle Geräte ab. Läuft in der
 * Middleware (Edge) und auf dem Server, daher nur Web Crypto.
 */

export const SESSION_COOKIE = "teller_sitzung";
export const SESSION_DAYS = 90;

type Env = Record<string, string | undefined>;

export function configuredPassword(env: Env = process.env): string | null {
  const value = env.TELLER_PASSWORT?.trim();
  return value ? value : null;
}

const encoder = new TextEncoder();

async function key(password: string): Promise<CryptoKey> {
  const material = await crypto.subtle.digest("SHA-256", encoder.encode(`teller-sitzung:${password}`));
  return crypto.subtle.importKey("raw", material, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[0-9a-f]+$/.test(hex) || hex.length % 2) return null;
  const bytes = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

export async function createSessionToken(password: string, now = Date.now()): Promise<string> {
  const expires = String(now + SESSION_DAYS * 86_400_000);
  const signature = await crypto.subtle.sign("HMAC", await key(password), encoder.encode(expires));
  return `${expires}.${toHex(signature)}`;
}

export async function verifySessionToken(token: string | undefined, password: string, now = Date.now()): Promise<boolean> {
  if (!token) return false;
  const [expires, signature] = token.split(".");
  if (!expires || !/^\d{10,16}$/.test(expires) || Number(expires) < now) return false;
  const bytes = signature ? fromHex(signature) : null;
  if (!bytes) return false;
  // verify vergleicht in konstanter Zeit
  return crypto.subtle.verify("HMAC", await key(password), bytes, encoder.encode(expires));
}

/** Passwort prüfen, ohne über die Laufzeit etwas zu verraten (beide Seiten erst hashen). */
export async function passwordMatches(given: string, password: string): Promise<boolean> {
  const k = await key("vergleich");
  const expected = await crypto.subtle.sign("HMAC", k, encoder.encode(password));
  return crypto.subtle.verify("HMAC", k, expected, encoder.encode(given));
}

/** Ohne Anmeldung erreichbar: Anmeldung, Cron (eigenes Geheimnis), App-Symbole und Offline-Seite. */
const PUBLIC = [/^\/anmelden$/, /^\/api\/anmelden$/, /^\/api\/cron$/, /^\/manifest\.webmanifest$/, /^\/icon\.svg$/, /^\/icons\//, /^\/offline\.html$/, /^\/sw\.js$/];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC.some((re) => re.test(pathname));
}

/** Nur Pfade innerhalb von Teller als Rücksprung zulassen (kein offener Redirect). */
export function safeNext(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/plan";
  return value;
}
