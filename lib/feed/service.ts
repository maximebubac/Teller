import { addDays, toIsoDate } from "@/lib/core/dates";
import type { Recipe } from "@/lib/core/types";
import type { Db } from "@/lib/db/client";
import { getJobRun, latestFeed, pruneFeed, replaceFeed, writeJobRun, type FeedEntry, type JobRun } from "@/lib/db/feed-repo";
import type { ImportResult } from "@/lib/recipes/import-service";
import type { SocialImportResult } from "@/lib/recipes/social-import";
import type { SocialPlatform } from "@/lib/social/oembed";
import type { RecipeSourceId } from "@/lib/sources/registry";
import type { ViralSearch } from "./viral-search";

export const VIRAL_JOB = "viral-feed";
/** Ein Feed gilt so lange als aktuell; danach zeigen wir wieder Beispiele statt veralteter Trends. */
export const FEED_MAX_AGE_DAYS = 7;
const KEEP_DAYS = 14;

export interface ViralFeedDeps {
  /** null = KI-Websuche aus (kein Schlüssel oder abgeschaltet) */
  search: ViralSearch | null;
  importWeb: (url: string) => Promise<ImportResult>;
  importSocial: (platform: SocialPlatform, url: string) => Promise<SocialImportResult>;
  sourceReady: (id: RecipeSourceId) => boolean;
}

export interface ViralFeedStatus {
  ok: boolean;
  skipped: boolean;
  count: number;
  message: string | null;
}

/**
 * Holt den Feed höchstens einmal pro Tag neu. Schlägt etwas fehl, bleibt der alte Feed stehen.
 * Jeder Link wird über die normalen Importwege geprüft – was sich nicht laden lässt, fällt heraus.
 */
export async function refreshViralFeed(
  db: Db,
  deps: ViralFeedDeps,
  { now = new Date(), force = false }: { now?: Date; force?: boolean } = {},
): Promise<ViralFeedStatus> {
  const today = toIsoDate(now);
  const previous = await getJobRun(db, VIRAL_JOB);
  if (!force && previous?.ranOn === today) {
    return { ok: previous.ok, skipped: true, count: previous.count, message: previous.message };
  }
  if (!deps.search) {
    return { ok: false, skipped: true, count: 0, message: "KI-Websuche ist aus (kein Schlüssel oder abgeschaltet)." };
  }

  const finish = async (run: Omit<JobRun, "job" | "ranOn">): Promise<ViralFeedStatus> => {
    await writeJobRun(db, { job: VIRAL_JOB, ranOn: today, ...run });
    return { ok: run.ok, skipped: false, count: run.count, message: run.message };
  };

  let candidates;
  try {
    candidates = await deps.search(today);
  } catch (error) {
    return finish({ ok: false, count: 0, message: error instanceof Error ? error.message : "Websuche fehlgeschlagen." });
  }

  const entries: FeedEntry[] = [];
  let dropped = 0;
  for (const candidate of candidates) {
    if (!deps.sourceReady(candidate.platform)) {
      dropped++;
      continue;
    }
    try {
      const result = candidate.platform === "web" ? await deps.importWeb(candidate.url) : await deps.importSocial(candidate.platform, candidate.url);
      // Nur planbare Treffer in den Feed: Ohne Zutaten nützt ein Rezept dort nichts.
      if (!result.ok || result.recipe.ingredients.length === 0 || entries.some((e) => e.recipeId === result.recipe.id)) {
        dropped++;
        continue;
      }
      entries.push({ recipeId: result.recipe.id, rank: entries.length + 1, reason: candidate.reason || null });
    } catch {
      dropped++;
    }
  }

  if (entries.length === 0) {
    return finish({ ok: false, count: 0, message: `Keiner der ${candidates.length} gefundenen Links ließ sich übernehmen.` });
  }
  await replaceFeed(db, today, entries);
  await pruneFeed(db, toIsoDate(addDays(now, -KEEP_DAYS)));
  return finish({ ok: true, count: entries.length, message: dropped > 0 ? `${dropped} Links verworfen (nicht abrufbar oder ohne Zutaten).` : null });
}

export interface FeedInfo {
  kind: "ki-websuche" | "beispiele";
  /** Tag der Websuche (nur bei ki-websuche) */
  day: string | null;
  /** Rezepte in Feed-Reihenfolge (Rang) */
  recipeIds: string[];
  reasons: Record<string, string>;
  lastRun: JobRun | null;
}

/** Aktueller Feed: Ergebnis der letzten Websuche, sonst die mitgelieferten Beispiele. */
export async function currentFeed(db: Db, recipes: readonly Recipe[], now = new Date()): Promise<FeedInfo> {
  const [feed, lastRun] = await Promise.all([latestFeed(db), getJobRun(db, VIRAL_JOB)]);
  const known = new Set(recipes.map((r) => r.id));
  const fresh = feed && feed.day >= toIsoDate(addDays(now, -FEED_MAX_AGE_DAYS));
  const entries = fresh ? feed.entries.filter((e) => known.has(e.recipeId)) : [];
  if (feed && entries.length > 0) {
    return {
      kind: "ki-websuche",
      day: feed.day,
      recipeIds: entries.map((e) => e.recipeId),
      reasons: Object.fromEntries(entries.filter((e) => e.reason).map((e) => [e.recipeId, e.reason!])),
      lastRun,
    };
  }
  return {
    kind: "beispiele",
    day: null,
    recipeIds: recipes.filter((r) => r.viral && !r.imported).map((r) => r.id),
    reasons: {},
    lastRun,
  };
}
