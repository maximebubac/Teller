import { aiModel, getAnthropic } from "@/lib/ai/client";
import { recipeExtractor } from "@/lib/ai/availability";
import { DEFAULT_PLZ } from "@/lib/data/app-data";
import type { Db } from "@/lib/db/client";
import { listKnownPlz } from "@/lib/db/offers-repo";
import { createProviders } from "@/lib/offers/registry";
import { refreshOffers, type SourceStatus } from "@/lib/offers/service";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";
import { importRecipeFromUrl } from "@/lib/recipes/import-service";
import { importSocialRecipe } from "@/lib/recipes/social-import";
import { isSourceReady } from "@/lib/sources/registry";
import { refreshViralFeed, type ViralFeedDeps, type ViralFeedStatus } from "./service";
import { createViralSearch } from "./viral-search";

/** Produktions-Abhängigkeiten des Viral-Feeds (Claude-Websuche + normale Importwege). */
export function viralFeedDeps(db: Db): ViralFeedDeps {
  const client = getAnthropic();
  return {
    search: client && isSourceReady("aiSearch") ? createViralSearch(client, aiModel()) : null,
    importWeb: (url) => importRecipeFromUrl(db, url, CATALOG_BY_ID),
    importSocial: (platform, url) => importSocialRecipe(db, { platform, url }, CATALOG_BY_ID, { extractor: recipeExtractor() }),
    sourceReady: isSourceReady,
  };
}

export interface DailyResult {
  offers: Record<string, SourceStatus[]>;
  viral: ViralFeedStatus;
}

/**
 * Tägliche Aufgaben: Angebote für alle bekannten PLZ und der Viral-Feed.
 * Beides ist pro Tag zwischengespeichert – mehrfaches Aufrufen kostet nichts extra.
 */
export async function runDailyJobs(db: Db, { now = new Date(), force = false } = {}): Promise<DailyResult> {
  const plzs = await listKnownPlz(db);
  const offers: Record<string, SourceStatus[]> = {};
  for (const plz of plzs.length ? plzs : [DEFAULT_PLZ]) {
    offers[plz] = await refreshOffers(db, plz, createProviders(), { now, force });
  }
  const viral = await refreshViralFeed(db, viralFeedDeps(db), { now, force });
  return { offers, viral };
}
