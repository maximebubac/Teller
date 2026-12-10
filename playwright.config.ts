import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

/**
 * Smoke-Test der wichtigsten Abläufe gegen den Produktions-Build.
 * Vorher einmal `npm run build`. Jeder Lauf bekommt eine frische Datenbank mit Beispieldaten.
 */
const PORT = 3200;
const DB_FILE = join(tmpdir(), `teller-e2e-${process.pid}.db`);

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    browserName: "chromium",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: "de-DE",
    trace: "off",
  },
  webServer: {
    command: `node node_modules/next/dist/bin/next start -p ${PORT}`,
    url: `http://localhost:${PORT}/plan`,
    reuseExistingServer: false,
    timeout: 90_000,
    env: {
      DATABASE_URL: `file:${DB_FILE}`,
      OFFER_PROVIDERS: "mock",
      // Nur damit die KI-Oberfläche erscheint – echte KI-Aufrufe werden im Test abgefangen.
      ANTHROPIC_API_KEY: "e2e-kein-echter-schluessel",
      // Keine Hintergrund-KI im Test (würde mit dem Platzhalter-Schlüssel nur ins Leere laufen)
      TELLER_KI_AUTOMATIK: "aus",
      CRON_SECRET: "e2e-geheimnis",
      // Keine Sicherungen in den Projektordner schreiben
      TELLER_SICHERUNG: "aus",
    },
  },
});
