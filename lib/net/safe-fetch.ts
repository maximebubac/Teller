import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { BlockedAddressError, createPinnedFetch } from "./pinned-fetch";

/**
 * Ruft eine vom Nutzer eingegebene Seite sicher ab (Schutz vor SSRF):
 * nur http/https auf Standard-Ports, keine privaten oder lokalen Adressen (auch nach Weiterleitungen),
 * Zeitlimit, Größenlimit, nur HTML.
 *
 * DNS-Rebinding: Der Abruf läuft über `createPinnedFetch`, der die Adresse beim Verbindungsaufbau
 * prüft – dieselbe Auflösung, mit der auch verbunden wird. Die Vorabprüfung bleibt für klare Meldungen.
 */

export type FetchErrorCode =
  | "ungueltige-url" | "nicht-erlaubt" | "nicht-gefunden" | "zeitueberschreitung" | "zu-gross"
  | "kein-html" | "http-fehler" | "zu-viele-weiterleitungen" | "netzwerk";

export class FetchPageError extends Error {
  constructor(
    readonly code: FetchErrorCode,
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "FetchPageError";
  }
}

export interface FetchPageOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  /** Für Tests: DNS-Auflösung ersetzen */
  resolve?: (hostname: string) => Promise<string[]>;
  /** Für Tests: fetch ersetzen */
  fetchImpl?: typeof fetch;
}

const USER_AGENT = "TellerRezeptImport/0.2 (privater Essensplaner; einzelner Abruf auf Nutzerwunsch)";

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

const PRIVATE_V4: [string, number][] = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
];

/** true für private, lokale, reservierte und Multicast-Adressen (IPv4 und IPv6). */
export function isPrivateAddress(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) {
    const n = ipv4ToInt(ip);
    return PRIVATE_V4.some(([base, bits]) => {
      const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
      return (n & mask) === (ipv4ToInt(base) & mask);
    });
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    return (
      lower === "::" || lower === "::1" || /^f[cd]/.test(lower) || /^fe[89ab]/.test(lower) ||
      /^ff/.test(lower) || lower.startsWith("2001:db8") || lower.startsWith("64:ff9b")
    );
  }
  return true; // Unbekanntes Format: lieber ablehnen
}

/** Prüft Form der URL (ohne Netzwerk). Wirft FetchPageError. */
export function assertPublicUrlShape(input: string | URL): URL {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new FetchPageError("ungueltige-url", "Das ist kein gültiger Link.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new FetchPageError("ungueltige-url", "Nur http- und https-Links werden unterstützt.");
  }
  if (url.username || url.password) throw new FetchPageError("nicht-erlaubt", "Links mit Zugangsdaten werden nicht abgerufen.");
  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new FetchPageError("nicht-erlaubt", "Nur Standard-Ports (80/443) werden abgerufen.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new FetchPageError("nicht-erlaubt", "Lokale Adressen werden nicht abgerufen.");
  }
  if (isIP(host) && isPrivateAddress(host)) throw new FetchPageError("nicht-erlaubt", "Private Adressen werden nicht abgerufen.");
  if (!isIP(host) && !host.includes(".")) throw new FetchPageError("ungueltige-url", "Der Link hat keine gültige Domain.");
  return url;
}

async function defaultResolve(hostname: string): Promise<string[]> {
  const records = await lookup(hostname, { all: true, verbatim: true });
  return records.map((r) => r.address);
}

async function assertPublicHost(url: URL, resolve: (h: string) => Promise<string[]>): Promise<void> {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) return; // bereits in assertPublicUrlShape geprüft
  let addresses: string[];
  try {
    addresses = await resolve(host);
  } catch {
    throw new FetchPageError("nicht-gefunden", `Die Seite ${host} wurde nicht gefunden.`);
  }
  if (addresses.length === 0) throw new FetchPageError("nicht-gefunden", `Die Seite ${host} wurde nicht gefunden.`);
  if (addresses.some(isPrivateAddress)) throw new FetchPageError("nicht-erlaubt", "Die Seite zeigt auf eine private Adresse.");
}

function charsetOf(contentType: string): string {
  const m = contentType.match(/charset=["']?([\w-]+)/i);
  const cs = (m?.[1] ?? "utf-8").toLowerCase();
  return ["utf-8", "utf8", "iso-8859-1", "latin1", "windows-1252", "iso-8859-15"].includes(cs) ? cs : "utf-8";
}

async function readLimited(response: Response, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > maxBytes) throw new FetchPageError("zu-gross", "Die Seite ist zu groß für einen Import.");
  if (!response.body) return new Uint8Array(await response.arrayBuffer());
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new FetchPageError("zu-gross", "Die Seite ist zu groß für einen Import.");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

export interface FetchedPage {
  /** Endgültige URL nach Weiterleitungen */
  url: string;
  html: string;
}

const pinnedFetch = createPinnedFetch(isPrivateAddress);

export async function fetchPage(input: string, options: FetchPageOptions = {}): Promise<FetchedPage> {
  const { timeoutMs = 10_000, maxBytes = 3 * 1024 * 1024, maxRedirects = 5 } = options;
  const resolve = options.resolve ?? defaultResolve;
  const doFetch = options.fetchImpl ?? pinnedFetch;
  const signal = AbortSignal.timeout(timeoutMs);

  let url = assertPublicUrlShape(input);
  for (let hop = 0; hop <= maxRedirects; hop++) {
    await assertPublicHost(url, resolve);
    let response: Response;
    try {
      response = await doFetch(url, {
        redirect: "manual",
        signal,
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
          "accept-language": "de-DE,de;q=0.9,en;q=0.6",
        },
      });
    } catch (error) {
      if (signal.aborted) throw new FetchPageError("zeitueberschreitung", "Die Seite hat zu lange nicht geantwortet.");
      if (error instanceof BlockedAddressError || (error as { code?: string }).code === "EBLOCKED") {
        throw new FetchPageError("nicht-erlaubt", "Die Seite zeigt auf eine private Adresse.");
      }
      throw new FetchPageError("netzwerk", `Die Seite war nicht erreichbar (${(error as Error).message}).`);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new FetchPageError("http-fehler", "Weiterleitung ohne Ziel.", response.status);
      url = assertPublicUrlShape(new URL(location, url));
      continue;
    }
    if (!response.ok) {
      const hint = response.status === 403 || response.status === 429 ? " Die Seite blockiert automatische Abrufe." : "";
      throw new FetchPageError("http-fehler", `Die Seite antwortete mit Fehler ${response.status}.${hint}`, response.status);
    }
    const type = response.headers.get("content-type") ?? "";
    if (type && !/html|xml/i.test(type)) throw new FetchPageError("kein-html", "Der Link führt nicht zu einer Webseite.");
    let bytes: Uint8Array;
    try {
      bytes = await readLimited(response, maxBytes);
    } catch (error) {
      if (error instanceof FetchPageError) throw error;
      if (signal.aborted) throw new FetchPageError("zeitueberschreitung", "Die Seite hat zu lange nicht geantwortet.");
      throw new FetchPageError("netzwerk", "Die Seite konnte nicht vollständig gelesen werden.");
    }
    return { url: url.toString(), html: new TextDecoder(charsetOf(type)).decode(bytes) };
  }
  throw new FetchPageError("zu-viele-weiterleitungen", "Zu viele Weiterleitungen.");
}
