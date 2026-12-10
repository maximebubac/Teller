import { startOfWeek, toIsoDate } from "@/lib/core/dates";
import { STORE_IDS } from "@/lib/core/stores";
import type { RecipeSuggester } from "@/lib/ai/suggestions";
import type { Db } from "@/lib/db/client";
import { getJobRun, writeJobRun } from "@/lib/db/feed-repo";
import { saveRecipe } from "@/lib/db/recipes-repo";
import type { ProductLookup } from "./normalize";
import { suggestRecipes } from "./suggestion-service";

/**
 * Wöchentliche KI-Rezepte: Claude schlägt zu den Angeboten der Woche neue Gerichte vor,
 * die automatisch in „Meine Rezepte“ landen – so wächst die Sammlung jede Woche.
 * Gespeichert werden nur vollständige Vorschläge, deren Zutaten fast alle einen Preis haben.
 */

export const WEEKLY_AI_JOB = "ki-wochenrezepte";

export interface WeeklyAiStatus {
  ok: boolean;
  skipped: boolean;
  count: number;
  message: string | null;
}

export async function refreshWeeklyAiRecipes(
  db: Db,
  suggester: RecipeSuggester | null,
  products: ProductLookup,
  { plz, now = new Date(), force = false }: { plz: string; now?: Date; force?: boolean },
): Promise<WeeklyAiStatus> {
  const week = toIsoDate(startOfWeek(now));
  const today = toIsoDate(now);
  const previous = await getJobRun(db, WEEKLY_AI_JOB);
  // Erfolg gilt für die ganze Woche, ein Fehlschlag nur für heute (morgen neuer Versuch)
  if (!force && previous && ((previous.ok && previous.ranOn === week) || (!previous.ok && previous.ranOn === today))) {
    return { ok: previous.ok, skipped: true, count: previous.count, message: previous.message };
  }
  if (!suggester) return { ok: false, skipped: true, count: 0, message: "Kein KI-Schlüssel hinterlegt." };

  try {
    // Ernährung und Ausschlüsse kennt nur der Browser – der Planer filtert später passend.
    const { previews } = await suggestRecipes(
      db,
      { plz, persons: 2, diet: "alles", exclusions: [], stores: [...STORE_IDS] },
      suggester,
      products,
      now,
    );
    let count = 0;
    for (const { recipe } of previews) {
      const unmatched = recipe.ingredients.filter((i) => !i.pantry && !i.productId).length;
      if (recipe.status !== "vollstaendig" || unmatched > 1) continue;
      await saveRecipe(db, recipe);
      count++;
    }
    const message = count > 0 ? null : "Keine passenden Vorschläge – nächste Woche neuer Versuch.";
    await writeJobRun(db, { job: WEEKLY_AI_JOB, ranOn: week, ok: true, count, message });
    return { ok: true, skipped: false, count, message };
  } catch (error) {
    const message = error instanceof Error ? error.message : "KI-Vorschläge fehlgeschlagen.";
    await writeJobRun(db, { job: WEEKLY_AI_JOB, ranOn: today, ok: false, count: 0, message });
    return { ok: false, skipped: false, count: 0, message };
  }
}
