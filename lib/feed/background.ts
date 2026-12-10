import { toIsoDate } from "@/lib/core/dates";
import { recipeSuggester } from "@/lib/ai/suggestions";
import type { Db } from "@/lib/db/client";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";
import { refreshWeeklyAiRecipes } from "@/lib/recipes/weekly-ai";
import { hasAiKey, type Env } from "@/lib/sources/registry";
import { viralFeedDeps } from "./deps";
import { refreshViralFeed } from "./service";

/**
 * KI-Automatik ohne Cron: Beim Laden einer Seite stößt der Server im Hintergrund die
 * täglichen bzw. wöchentlichen KI-Aufgaben an (Viral-Suche, neue Wochenrezepte).
 * Die Seite wartet nicht darauf; Ergebnisse erscheinen beim nächsten Laden.
 * Höchstens ein Lauf gleichzeitig und ein Anstoß pro Tag und Prozess; ob wirklich
 * etwas abgerufen wird, entscheiden die Aufgaben selbst anhand der letzten Läufe (job_runs).
 */

const state = globalThis as unknown as { tellerBackgroundDay?: string; tellerBackgroundRun?: Promise<void> | null };

export function aiAutomationEnabled(env: Env = process.env): boolean {
  return hasAiKey(env) && env.TELLER_KI_AUTOMATIK?.trim().toLowerCase() !== "aus";
}

export function kickOffBackgroundJobs(db: Db, plz: string, now = new Date(), env: Env = process.env): Promise<void> | null {
  if (!aiAutomationEnabled(env)) return null;
  const today = toIsoDate(now);
  if (state.tellerBackgroundRun || state.tellerBackgroundDay === today) return null;
  state.tellerBackgroundDay = today;
  state.tellerBackgroundRun = (async () => {
    await refreshViralFeed(db, viralFeedDeps(db), { now });
    await refreshWeeklyAiRecipes(db, recipeSuggester(), CATALOG_BY_ID, { plz, now });
  })()
    .catch((error) => {
      // Fehler landen in job_runs bzw. im Server-Log – die App läuft ohne KI weiter.
      console.error("[teller] KI-Hintergrundaufgaben fehlgeschlagen:", error);
    })
    .finally(() => {
      state.tellerBackgroundRun = null;
    });
  return state.tellerBackgroundRun;
}
