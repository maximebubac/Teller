import { DEFAULT_PLZ } from "@/lib/data/app-data";
import { isLocalDatabase, weeklyBackup, type BackupResult } from "@/lib/db/backup";
import type { Db } from "@/lib/db/client";
import { listKnownPlz } from "@/lib/db/offers-repo";
import { createProviders } from "@/lib/offers/registry";
import { refreshOffers, type SourceStatus } from "@/lib/offers/service";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";
import { refreshWeeklyAiRecipes, type WeeklyAiStatus } from "@/lib/recipes/weekly-ai";
import { recipeSuggester } from "@/lib/ai/suggestions";
import { viralFeedDeps } from "./deps";
import { refreshViralFeed, type ViralFeedStatus } from "./service";

export { viralFeedDeps };

export interface DailyResult {
  offers: Record<string, SourceStatus[]>;
  viral: ViralFeedStatus;
  weeklyAi: WeeklyAiStatus;
  backup: BackupResult | { error: string } | null;
}

/**
 * Tägliche Aufgaben: Angebote für alle bekannten PLZ, der Viral-Feed und (einmal pro Woche) neue KI-Rezepte.
 * Beides ist pro Tag zwischengespeichert – mehrfaches Aufrufen kostet nichts extra.
 */
export async function runDailyJobs(db: Db, { now = new Date(), force = false } = {}): Promise<DailyResult> {
  const plzs = await listKnownPlz(db);
  const offers: Record<string, SourceStatus[]> = {};
  for (const plz of plzs.length ? plzs : [DEFAULT_PLZ]) {
    offers[plz] = await refreshOffers(db, plz, createProviders(), { now, force });
  }
  const viral = await refreshViralFeed(db, viralFeedDeps(db), { now, force });
  const weeklyAi = await refreshWeeklyAiRecipes(db, recipeSuggester(), CATALOG_BY_ID, {
    plz: plzs[0] ?? DEFAULT_PLZ,
    now,
    force,
  });
  let backup: DailyResult["backup"] = null;
  if (isLocalDatabase()) {
    backup = await weeklyBackup(db, { now }).catch((error) => ({ error: error instanceof Error ? error.message : "Sicherung fehlgeschlagen" }));
  }
  return { offers, viral, weeklyAi, backup };
}
