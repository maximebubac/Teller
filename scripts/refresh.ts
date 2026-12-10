/**
 * Tägliche Aufgaben von Hand starten: npm run refresh [-- --force]
 * Lädt Angebote für alle bekannten PLZ und den Feed „Gerade viral“ (nur mit ANTHROPIC_API_KEY).
 */
import { openDb } from "@/lib/db/client";
import { runDailyJobs } from "@/lib/feed/daily";

async function main() {
  const db = await openDb(process.env.DATABASE_URL ?? "file:data/teller.db");
  const result = await runDailyJobs(db, { force: process.argv.includes("--force") });
  for (const [plz, statuses] of Object.entries(result.offers)) {
    for (const s of statuses) {
      console.log(`Angebote ${plz} · ${s.label}: ${s.ok ? `${s.count} Angebote` : `Fehler – ${s.message}`}`);
    }
  }
  const v = result.viral;
  console.log(`Gerade viral: ${v.skipped ? "übersprungen" : v.ok ? `${v.count} Rezepte` : "fehlgeschlagen"}${v.message ? ` – ${v.message}` : ""}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
