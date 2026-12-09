import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/lib/db/client";
import { PRODUCT_BY_ID } from "@/lib/mock/products";
import { RateLimiter } from "@/lib/net/rate-limit";
import { assertPublicUrlShape, fetchPage, FetchPageError, isPrivateAddress } from "@/lib/net/safe-fetch";
import { importRecipeFromUrl } from "@/lib/recipes/import-service";

const publicDns = async () => ["93.184.216.34"];
const html = (body: string, init: ResponseInit = {}) =>
  new Response(body, { status: 200, headers: { "content-type": "text/html; charset=utf-8" }, ...init });

async function code(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "ok";
  } catch (e) {
    return e instanceof FetchPageError ? e.code : "anderer-fehler";
  }
}

describe("Adressprüfung", () => {
  it.each([
    ["127.0.0.1", true], ["10.1.2.3", true], ["172.20.0.1", true], ["192.168.178.1", true], ["169.254.169.254", true],
    ["100.64.0.1", true], ["0.0.0.0", true], ["::1", true], ["fd00::1", true], ["fe80::1", true], ["::ffff:127.0.0.1", true],
    ["93.184.216.34", false], ["2a00:1450:4001:80b::200e", false], ["kein-ip", true],
  ])("%s privat = %s", (ip, expected) => {
    expect(isPrivateAddress(ip)).toBe(expected);
  });

  it.each([
    ["ftp://example.com/x", "ungueltige-url"],
    ["http://localhost:3000/", "nicht-erlaubt"],
    ["http://127.0.0.1/", "nicht-erlaubt"],
    ["http://[::1]/", "nicht-erlaubt"],
    ["https://user:pw@example.com/", "nicht-erlaubt"],
    ["https://example.com:8080/", "nicht-erlaubt"],
    ["https://intranet/", "ungueltige-url"],
  ])("weist %s ab", (url, expected) => {
    expect(() => assertPublicUrlShape(url)).toThrowError(FetchPageError);
    try {
      assertPublicUrlShape(url);
    } catch (e) {
      expect((e as FetchPageError).code).toBe(expected);
    }
  });
});

describe("Abruf", () => {
  it("lehnt Domains ab, die auf private Adressen zeigen", async () => {
    expect(await code(fetchPage("https://rebind.example.com/", { resolve: async () => ["10.0.0.5"], fetchImpl: async () => html("x") }))).toBe(
      "nicht-erlaubt",
    );
  });

  it("prüft jedes Weiterleitungsziel erneut", async () => {
    const fetchImpl = async () => new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest" } });
    expect(await code(fetchPage("https://example.com/", { resolve: publicDns, fetchImpl }))).toBe("nicht-erlaubt");
  });

  it("folgt erlaubten Weiterleitungen und liefert die Ziel-URL", async () => {
    let calls = 0;
    const fetchImpl = async () =>
      ++calls === 1 ? new Response(null, { status: 301, headers: { location: "/neu" } }) : html("<title>ok</title>");
    const page = await fetchPage("https://example.com/alt", { resolve: publicDns, fetchImpl });
    expect(page.url).toBe("https://example.com/neu");
    expect(page.html).toContain("ok");
  });

  it("bricht bei zu großen Seiten ab", async () => {
    const fetchImpl = async () => html("x".repeat(2000));
    expect(await code(fetchPage("https://example.com/", { resolve: publicDns, fetchImpl, maxBytes: 1000 }))).toBe("zu-gross");
  });

  it("akzeptiert nur HTML", async () => {
    const fetchImpl = async () => new Response("{}", { headers: { "content-type": "application/pdf" } });
    expect(await code(fetchPage("https://example.com/x.pdf", { resolve: publicDns, fetchImpl }))).toBe("kein-html");
  });

  it("meldet HTTP-Fehler verständlich", async () => {
    const fetchImpl = async () => new Response("nein", { status: 403 });
    await expect(fetchPage("https://example.com/", { resolve: publicDns, fetchImpl })).rejects.toThrow(/blockiert automatische Abrufe/);
  });

  it("dekodiert ISO-8859-1", async () => {
    const bytes = new Uint8Array([0x4b, 0xfc, 0x72, 0x62, 0x69, 0x73]); // „Kürbis“ in Latin-1
    const fetchImpl = async () => new Response(bytes, { headers: { "content-type": "text/html; charset=ISO-8859-1" } });
    expect((await fetchPage("https://example.com/", { resolve: publicDns, fetchImpl })).html).toBe("Kürbis");
  });
});

describe("Rate-Limit", () => {
  it("erlaubt n Aufrufe pro Fenster", () => {
    const rl = new RateLimiter(2, 60_000);
    expect(rl.take("a", 0)).toBe(true);
    expect(rl.take("a", 1)).toBe(true);
    expect(rl.take("a", 2)).toBe(false);
    expect(rl.retryAfter("a", 2)).toBe(60);
    expect(rl.take("b", 2)).toBe(true);
    expect(rl.take("a", 60_001)).toBe(true);
  });
});

describe("Import-Ablauf (ohne Netz)", () => {
  let dir: string;
  let db: Db;
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "teller-import-"));
    db = await openDb(`file:${join(dir, "t.db")}`);
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const page = readFileSync(join(__dirname, "../fixtures/recipes/01-portal-single-object.html"), "utf8");

  it("importiert, speichert und erkennt den Link beim zweiten Mal wieder", async () => {
    let fetches = 0;
    const opts = { resolve: publicDns, fetchImpl: async () => (fetches++, html(page)) };
    const first = await importRecipeFromUrl(db, "https://kochportal.example.com/dal?utm_source=x", PRODUCT_BY_ID, opts);
    expect(first.ok && first.recipe.title).toBe("Rote-Linsen-Dal mit Reis");
    expect(first.ok && first.recipe.source.url).toBe("https://kochportal.example.com/dal");
    const second = await importRecipeFromUrl(db, "https://kochportal.example.com/dal", PRODUCT_BY_ID, opts);
    expect(second.ok && second.existing).toBe(true);
    expect(fetches).toBe(1);
  });

  it("meldet Seiten ohne Rezept", async () => {
    const opts = { resolve: publicDns, fetchImpl: async () => html("<html><body>Hallo</body></html>") };
    const r = await importRecipeFromUrl(db, "https://leer.example.com/", PRODUCT_BY_ID, opts);
    expect(r).toEqual({ ok: false, status: 422, message: "Auf dieser Seite wurde kein Rezept gefunden." });
  });
});
