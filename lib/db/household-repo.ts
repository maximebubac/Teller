import { and, eq, sql } from "drizzle-orm";
import type { Db } from "./client";
import { household } from "./schema";

/**
 * Geteilter Haushalt: ein Datensatz mit dem App-Zustand und einem Versionszähler.
 * Schreiben gelingt nur auf Basis der aktuellen Version (optimistische Sperre) – sonst bekommt
 * das Gerät den aktuellen Stand zurück und führt seine Änderungen damit zusammen.
 */

const ROW = 1;

export interface HouseholdRecord {
  version: number;
  state: unknown;
  updatedAt: Date;
}

export async function getHousehold(db: Db): Promise<HouseholdRecord | null> {
  const [row] = await db.select().from(household).where(eq(household.id, ROW));
  if (!row) return null;
  return { version: row.version, state: JSON.parse(row.state), updatedAt: row.updatedAt };
}

export type SaveResult = { ok: true; version: number } | { ok: false; current: HouseholdRecord | null };

export async function saveHousehold(db: Db, baseVersion: number, state: unknown, now = new Date()): Promise<SaveResult> {
  const json = JSON.stringify(state);
  if (baseVersion === 0) {
    const inserted = await db
      .insert(household)
      .values({ id: ROW, state: json, version: 1, updatedAt: now })
      .onConflictDoNothing()
      .returning({ version: household.version });
    if (inserted.length === 1) return { ok: true, version: 1 };
    return { ok: false, current: await getHousehold(db) };
  }
  const updated = await db
    .update(household)
    .set({ state: json, version: sql`${household.version} + 1`, updatedAt: now })
    .where(and(eq(household.id, ROW), eq(household.version, baseVersion)))
    .returning({ version: household.version });
  if (updated.length === 1) return { ok: true, version: updated[0].version };
  return { ok: false, current: await getHousehold(db) };
}

/** Haushalt auflösen (alle Geräte arbeiten danach wieder nur lokal) */
export async function clearHousehold(db: Db): Promise<void> {
  await db.delete(household).where(eq(household.id, ROW));
}
