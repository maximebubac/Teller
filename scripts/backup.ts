/**
 * Sicherung sofort anlegen: npm run sicherung
 * Schreibt eine Kopie der Datenbank nach data/sicherungen (bzw. TELLER_SICHERUNG_ORDNER).
 */
import { backupDir, isLocalDatabase, weeklyBackup } from "@/lib/db/backup";
import { openDb } from "@/lib/db/client";

async function main() {
  if (!isLocalDatabase()) throw new Error("DATABASE_URL zeigt nicht auf eine lokale Datei – bitte beim Anbieter sichern.");
  const db = await openDb(process.env.DATABASE_URL ?? "file:data/teller.db");
  const result = await weeklyBackup(db, { force: true });
  console.log(`Sicherung angelegt: ${backupDir()}/teller-${result.created}.db`);
  console.log(`Vorhanden: ${result.backups.join(", ")}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
