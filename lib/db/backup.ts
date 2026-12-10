import { mkdir, readdir, rm, stat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { sql } from "drizzle-orm";
import { startOfWeek, toIsoDate } from "@/lib/core/dates";
import type { Db } from "./client";

/**
 * Automatische Sicherung: einmal pro Woche eine vollständige Kopie der Datenbank
 * (Rezepte, gelernte Preise, Angebote, geteilter Haushalt) nach `data/sicherungen`.
 * `VACUUM INTO` schreibt eine in sich stimmige Kopie, auch während Teller läuft.
 * Die letzten 8 Sicherungen bleiben erhalten, ältere werden gelöscht.
 */

export const KEEP_BACKUPS = 8;
const FILE = /^teller-(\d{4}-\d{2}-\d{2})\.db$/;

type Env = Record<string, string | undefined>;

/** Nur lokale SQLite-Dateien lassen sich so sichern (nicht z. B. eine entfernte libsql-Datenbank). */
export function isLocalDatabase(env: Env = process.env): boolean {
  return !env.DATABASE_URL || env.DATABASE_URL.startsWith("file:");
}

export function backupDir(env: Env = process.env): string {
  const custom = env.TELLER_SICHERUNG_ORDNER?.trim();
  if (custom) return isAbsolute(custom) ? custom : join(process.cwd(), custom);
  return join(process.cwd(), "data", "sicherungen");
}

export interface BackupResult {
  created: string | null;
  removed: string[];
  /** Vorhandene Sicherungen nach dem Lauf, neueste zuerst (Datum JJJJ-MM-TT) */
  backups: string[];
}

/** Vorhandene Sicherungen (Datum, neueste zuerst) – für die Anzeige in den Einstellungen. */
export async function listBackupDates(env: Env = process.env): Promise<string[]> {
  if (!isLocalDatabase(env) || env.TELLER_SICHERUNG?.trim().toLowerCase() === "aus") return [];
  return listBackups(backupDir(env));
}

async function listBackups(dir: string): Promise<string[]> {
  const names = await readdir(dir).catch(() => [] as string[]);
  return names.flatMap((n) => (FILE.test(n) ? [n.match(FILE)![1]] : [])).sort().reverse();
}

/** Legt eine Sicherung an, falls es für die laufende Woche noch keine gibt (oder `force`). */
export async function weeklyBackup(db: Db, { now = new Date(), dir = backupDir(), force = false } = {}): Promise<BackupResult> {
  await mkdir(dir, { recursive: true });
  const existing = await listBackups(dir);
  const weekStart = toIsoDate(startOfWeek(now));
  const today = toIsoDate(now);
  let created: string | null = null;
  if (force || !existing.some((d) => d >= weekStart)) {
    const target = join(dir, `teller-${today}.db`);
    // VACUUM INTO verweigert vorhandene Ziele – eine Sicherung vom selben Tag wird ersetzt.
    await rm(target, { force: true });
    await db.run(sql`VACUUM INTO ${target}`);
    if ((await stat(target)).size === 0) throw new Error("Sicherung ist leer.");
    created = today;
  }
  const all = await listBackups(dir);
  const removed = all.slice(KEEP_BACKUPS);
  for (const date of removed) await rm(join(dir, `teller-${date}.db`), { force: true });
  return { created, removed, backups: all.slice(0, KEEP_BACKUPS) };
}

const state = globalThis as unknown as { tellerBackupDay?: string; tellerBackupRun?: Promise<void> | null };

/** Beim Öffnen von Teller einmal am Tag prüfen, ob die Wochensicherung fällig ist (ohne KI, ohne Warten). */
export function kickOffBackup(db: Db, now = new Date(), env: Env = process.env): Promise<void> | null {
  if (!isLocalDatabase(env) || env.TELLER_SICHERUNG?.trim().toLowerCase() === "aus") return null;
  const today = toIsoDate(now);
  if (state.tellerBackupRun || state.tellerBackupDay === today) return null;
  state.tellerBackupDay = today;
  state.tellerBackupRun = weeklyBackup(db, { now, dir: backupDir(env) })
    .then((r) => {
      if (r.created) console.info(`[teller] Sicherung angelegt: teller-${r.created}.db`);
    })
    .catch((error) => console.error("[teller] Sicherung fehlgeschlagen:", error))
    .finally(() => {
      state.tellerBackupRun = null;
    });
  return state.tellerBackupRun;
}
