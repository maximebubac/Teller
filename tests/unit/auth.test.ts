import { describe, expect, it } from "vitest";
import {
  configuredPassword,
  createSessionToken,
  isPublicPath,
  passwordMatches,
  safeNext,
  SESSION_DAYS,
  verifySessionToken,
} from "@/lib/auth/session";

const NOW = Date.UTC(2026, 11, 10);

describe("Passwortschutz", () => {
  it("ist nur mit gesetztem TELLER_PASSWORT aktiv", () => {
    expect(configuredPassword({})).toBeNull();
    expect(configuredPassword({ TELLER_PASSWORT: "  " })).toBeNull();
    expect(configuredPassword({ TELLER_PASSWORT: "geheim" })).toBe("geheim");
  });

  it("prüft das Passwort", async () => {
    expect(await passwordMatches("geheim", "geheim")).toBe(true);
    expect(await passwordMatches("Geheim", "geheim")).toBe(false);
    expect(await passwordMatches("", "geheim")).toBe(false);
  });

  it("stellt signierte Sitzungen aus, die ablaufen und an das Passwort gebunden sind", async () => {
    const token = await createSessionToken("geheim", NOW);
    expect(await verifySessionToken(token, "geheim", NOW + 1000)).toBe(true);
    expect(await verifySessionToken(token, "geheim", NOW + (SESSION_DAYS + 1) * 86_400_000)).toBe(false);
    expect(await verifySessionToken(token, "neues-passwort", NOW)).toBe(false);

    const [expires, signature] = token.split(".");
    expect(await verifySessionToken(`${Number(expires) + 86_400_000}.${signature}`, "geheim", NOW)).toBe(false);
    expect(await verifySessionToken(`${expires}.${signature.slice(0, -2)}00`, "geheim", NOW)).toBe(false);
    for (const broken of [undefined, "", "abc", `${expires}.`, `${expires}.xyz`]) {
      expect(await verifySessionToken(broken, "geheim", NOW)).toBe(false);
    }
  });

  it("lässt nur Anmeldung, Cron und App-Symbole ohne Sitzung durch", () => {
    for (const p of ["/anmelden", "/api/anmelden", "/api/cron", "/manifest.webmanifest", "/icons/icon-192.png", "/sw.js"]) {
      expect(isPublicPath(p)).toBe(true);
    }
    for (const p of ["/plan", "/", "/api/prices/receipt", "/api/offers/import", "/anmelden/x", "/api/cronjob"]) {
      expect(isPublicPath(p)).toBe(false);
    }
  });

  it("springt nach der Anmeldung nur innerhalb von Teller zurück", () => {
    expect(safeNext("/liste?x=1")).toBe("/liste?x=1");
    for (const bad of [null, "", "https://boese.example", "//boese.example", "/\\boese.example"]) expect(safeNext(bad)).toBe("/plan");
  });
});
