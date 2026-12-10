import type { Product, Recipe } from "@/lib/core/types";
import { kickOffBackup, listBackupDates } from "@/lib/db/backup";
import type { Db } from "@/lib/db/client";
import { aiAutomationEnabled, kickOffBackgroundJobs } from "@/lib/feed/background";
import { currentFeed, type FeedInfo } from "@/lib/feed/service";
import { getJobRun, type JobRun } from "@/lib/db/feed-repo";
import { WEEKLY_AI_JOB } from "@/lib/recipes/weekly-ai";
import { listPriceRows } from "@/lib/db/prices-repo";
import { listRecipes } from "@/lib/db/recipes-repo";
import { createProviders } from "@/lib/offers/registry";
import { currentOffers, importStatuses, refreshOffers, type SourceStatus } from "@/lib/offers/service";
import type { MatchedOffer } from "@/lib/offers/types";
import { CATALOG } from "@/lib/prices/catalog";
import { buildProducts, resolvePrices } from "@/lib/prices/price-book";
import { hasAiKey, recipeSourceStatuses, type RecipeSourceStatus } from "@/lib/sources/registry";

export const PLZ_COOKIE = "teller_plz";
export const DEFAULT_PLZ = "10115";

export function sanitizePlz(value: string | undefined): string {
  return value && /^\d{5}$/.test(value) ? value : DEFAULT_PLZ;
}

export interface AppData {
  plz: string;
  recipes: Recipe[];
  products: Product[];
  offers: MatchedOffer[];
  sources: SourceStatus[];
  /** Rezeptquellen und ihr Zustand (für Einstellungen und Import-Hinweise) */
  recipeSources: RecipeSourceStatus[];
  /** Claude-Schlüssel hinterlegt – Beschreibungen können ausgelesen werden */
  aiAvailable: boolean;
  /** Feed „Gerade viral“: letzte KI-Websuche oder „Ideen der Woche“ */
  feed: FeedInfo;
  /** KI-Automatik an (Schlüssel da, nicht abgeschaltet) */
  aiAutomation: boolean;
  /** Letzter Lauf der wöchentlichen KI-Rezepte */
  weeklyAi: JobRun | null;
  /** Mit TELLER_PASSWORT geschützt (Abmelden anbieten) */
  passwordProtected: boolean;
  /** Vorhandene Sicherungen (Datum, neueste zuerst); null = Sicherung aus */
  backups: string[] | null;
}

/** Alles, was die Oberfläche braucht – Angebote höchstens einmal pro Tag und PLZ neu abgerufen. */
export async function loadAppData(db: Db, plz: string, now = new Date()): Promise<AppData> {
  const fetched = await refreshOffers(db, plz, createProviders(), { now });
  const [recipes, rows, offers, imported] = await Promise.all([
    listRecipes(db),
    listPriceRows(db),
    currentOffers(db, plz, now),
    importStatuses(db, plz),
  ]);
  const sources = [...fetched, ...imported];
  const [feed, weeklyAi, backups] = await Promise.all([currentFeed(db, recipes, now), getJobRun(db, WEEKLY_AI_JOB), listBackupDates()]);
  // KI-Aufgaben im Hintergrund anstoßen – die Seite wartet nicht darauf
  void kickOffBackgroundJobs(db, plz, now);
  void kickOffBackup(db, now);
  return {
    plz,
    recipes,
    products: buildProducts(CATALOG, resolvePrices(rows), offers),
    offers,
    sources,
    recipeSources: recipeSourceStatuses(),
    aiAvailable: hasAiKey(),
    feed,
    aiAutomation: aiAutomationEnabled(),
    weeklyAi,
    passwordProtected: Boolean(process.env.TELLER_PASSWORT?.trim()),
    backups: process.env.TELLER_SICHERUNG?.trim().toLowerCase() === "aus" ? null : backups,
  };
}
