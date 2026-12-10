import { desc, eq, inArray, lt } from "drizzle-orm";
import type { Db } from "./client";
import { feedItems, jobRuns, recipes } from "./schema";

export interface FeedEntry {
  recipeId: string;
  rank: number;
  reason: string | null;
}

export interface JobRun {
  job: string;
  ranOn: string;
  ok: boolean;
  count: number;
  message: string | null;
}

/** Ersetzt den Feed eines Tages und markiert die Rezepte als „viral“. */
export async function replaceFeed(db: Db, day: string, entries: readonly FeedEntry[]): Promise<void> {
  await db.batch([
    db.delete(feedItems).where(eq(feedItems.day, day)),
    ...(entries.length
      ? [
          db.insert(feedItems).values(entries.map((e) => ({ day, recipeId: e.recipeId, rank: e.rank, reason: e.reason }))),
          db.update(recipes).set({ viral: true }).where(inArray(recipes.id, entries.map((e) => e.recipeId))),
        ]
      : []),
  ]);
}

/** Neuester Feed (Tag mit Einträgen), sortiert nach Rang. */
export async function latestFeed(db: Db): Promise<{ day: string; entries: FeedEntry[] } | null> {
  const [latest] = await db.select({ day: feedItems.day }).from(feedItems).orderBy(desc(feedItems.day)).limit(1);
  if (!latest) return null;
  const rows = await db.select().from(feedItems).where(eq(feedItems.day, latest.day)).orderBy(feedItems.rank);
  return { day: latest.day, entries: rows.map((r) => ({ recipeId: r.recipeId, rank: r.rank, reason: r.reason })) };
}

/** Alte Feed-Tage entfernen (die Rezepte bleiben erhalten). */
export async function pruneFeed(db: Db, beforeDay: string): Promise<void> {
  await db.delete(feedItems).where(lt(feedItems.day, beforeDay));
}

export async function getJobRun(db: Db, job: string): Promise<JobRun | null> {
  const [row] = await db.select().from(jobRuns).where(eq(jobRuns.job, job)).limit(1);
  return row ?? null;
}

export async function writeJobRun(db: Db, run: JobRun): Promise<void> {
  await db
    .insert(jobRuns)
    .values(run)
    .onConflictDoUpdate({ target: jobRuns.job, set: { ranOn: run.ranOn, ok: run.ok, count: run.count, message: run.message } });
}
