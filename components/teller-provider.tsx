"use client";

import { MotionConfig } from "framer-motion";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState } from "react";
import { cookingPortions, createInitialState, parseStoredState, reducer, type Action, type AppState } from "@/lib/app/state";
import { rollStock } from "@/lib/app/stock";
import { useHouseholdSync, type HouseholdSync } from "./use-household-sync";
import { startOfWeek, toIsoDate } from "@/lib/core/dates";
import type { Product, Recipe } from "@/lib/core/types";
import type { StoreId } from "@/lib/core/stores";
import type { AppData } from "@/lib/data/app-data";
import { DEFAULT_PLAN } from "@/lib/mock/default-plan";
import { importedWeeks, storesDueForImport, type ImportedWeek } from "@/lib/offers/import-reminder";
import { relateOffersToPlan, type OfferOverview } from "@/lib/offers/plan-relation";
import type { SourceStatus } from "@/lib/offers/service";
import { evaluatePlan, priceRecipe, type PlanEvaluation, type RecipePricing } from "@/lib/planner/evaluate";
import { optimizePlan } from "@/lib/planner/optimizer";
import type { Preferences } from "@/lib/planner/preferences";
import type { PlanContext } from "@/lib/planner/score";
import type { RecipeSourceStatus } from "@/lib/sources/registry";
import type { FeedInfo } from "@/lib/feed/service";
import type { JobRun } from "@/lib/db/feed-repo";

const STORAGE_KEY = "teller:v1";

export interface PlanDay {
  dayIndex: number;
  recipe: Recipe;
  pricing: RecipePricing;
}

interface TellerContextValue {
  /** Alle Rezepte aus der Datenbank (importierte zuerst) */
  recipes: Recipe[];
  recipeById: ReadonlyMap<string, Recipe>;
  preferences: Preferences;
  state: AppState;
  dispatch: React.Dispatch<Action>;
  now: Date;
  days: PlanDay[];
  evaluation: PlanEvaluation;
  /** Angebote der Lieblingsläden, bezogen auf den Plan */
  offers: OfferOverview;
  /** Produkte mit aktuellen Preisen je Laden */
  productById: ReadonlyMap<string, Product>;
  /** PLZ, für die der Server die Angebote geladen hat */
  offersPlz: string;
  sources: SourceStatus[];
  /** Selbst übernommene Prospekte, die noch gelten (je Laden) */
  importedWeeks: ImportedWeek[];
  /** Läden, deren Wochenangebote übernommen werden sollten (Erinnerung) */
  importsDue: StoreId[];
  recipeSources: RecipeSourceStatus[];
  aiAvailable: boolean;
  aiAutomation: boolean;
  weeklyAi: JobRun | null;
  passwordProtected: boolean;
  /** „Haushalt teilen“: Abgleich über den Teller-Server */
  household: HouseholdSync;
  /** Vorhandene Sicherungen (neueste zuerst); null = abgeschaltet */
  backups: string[] | null;
  feed: FeedInfo;
  priceOf: (recipe: Recipe) => RecipePricing;
  /** Gesamtpreis eines beliebigen Plans im aktuellen Modus */
  totalOf: (plan: readonly Recipe[]) => number;
  /** Eingaben für Bewertung und Optimierer (Personen, Modus, Läden, Preise, Budget) */
  planContext: PlanContext;
  /** Aktueller Plan als Rezepte (alle 7 Tage, auch über die Mahlzeitenzahl hinaus) */
  fullPlan: Recipe[];
}

const TellerContext = createContext<TellerContextValue | null>(null);

export function TellerProvider({ children, data }: { children: React.ReactNode; data: AppData }) {
  const library = data.recipes;
  const router = useRouter();
  const [state, dispatch] = useReducer(reducer, DEFAULT_PLAN, createInitialState);
  const productById = useMemo(() => new Map(data.products.map((p) => [p.id, p])), [data.products]);
  const [now, setNow] = useState<Date | null>(null);
  const recipeById = useMemo(() => new Map(library.map((r) => [r.id, r])), [library]);
  // Fallback, falls ein Rezept fehlt (z. B. gelöscht): erstes verfügbares Rezept
  const resolve = useCallback((id: string) => recipeById.get(id) ?? recipeById.get(DEFAULT_PLAN[0]) ?? library[0], [recipeById, library]);

  // Zustand erst im Browser laden – vermeidet Hydration-Abweichungen bei Datum und localStorage.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? parseStoredState(JSON.parse(raw), new Set(library.map((r) => r.id)), DEFAULT_PLAN) : null;
      if (parsed) dispatch({ type: "replace", state: parsed });
    } catch {
      // Defekter Speicher: mit Standardwerten weitermachen.
    }
    setNow(new Date());
    // Nur beim ersten Laden; spätere Änderungen der Bibliothek ersetzen den Plan nicht.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!now) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Speicher voll oder privat: App bleibt nutzbar, nur ohne Persistenz.
    }
  }, [state, now]);

  const knownIds = useMemo(() => new Set(library.map((r) => r.id)), [library]);
  const normalize = useCallback((raw: unknown) => parseStoredState(raw, knownIds, DEFAULT_PLAN), [knownIds]);
  const household = useHouseholdSync(state, dispatch, now !== null, normalize);

  const { settings } = state;
  /** Gekocht wird für die Personen plus Reste fürs Mittagessen */
  const portions = cookingPortions(settings);

  // Angebote gelten je PLZ: Server über Cookie informieren und neu laden, wenn sie abweicht.
  useEffect(() => {
    if (!now || settings.plz === data.plz) return;
    document.cookie = `teller_plz=${settings.plz}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  }, [now, settings.plz, data.plz, router]);

  const recipes = useMemo(
    () => state.plan.slice(0, settings.meals).map(resolve),
    [state.plan, settings.meals, resolve],
  );
  const disliked = useMemo(
    () => new Set(Object.entries(state.ratings).flatMap(([id, r]) => (r === -1 ? [id] : []))),
    [state.ratings],
  );
  const liked = useMemo(
    () => new Set(Object.entries(state.ratings).flatMap(([id, r]) => (r === 1 ? [id] : []))),
    [state.ratings],
  );
  const preferences = useMemo<Preferences>(
    () => ({ diet: settings.diet, exclusions: settings.exclusions, disliked }),
    [settings.diet, settings.exclusions, disliked],
  );

  const stock = useMemo(() => new Map(Object.entries(state.stock)), [state.stock]);

  const evaluation = useMemo(
    () => evaluatePlan(recipes, portions, settings.mode, settings.favoriteStores, productById, undefined, stock),
    [recipes, portions, settings.mode, settings.favoriteStores, productById, stock],
  );

  const priceOf = useCallback(
    (recipe: Recipe) => priceRecipe(recipe, portions, evaluation.allowedStores, productById),
    [portions, evaluation.allowedStores, productById],
  );

  const totalOf = useCallback(
    (plan: readonly Recipe[]) =>
      evaluatePlan(plan, portions, settings.mode, settings.favoriteStores, productById, undefined, stock).totalCents,
    [portions, settings.mode, settings.favoriteStores, productById, stock],
  );

  const planContext = useMemo<PlanContext>(
    () => ({
      persons: portions,
      mode: settings.mode,
      favoriteStores: settings.favoriteStores,
      products: productById,
      budgetCents: settings.budgetCents,
      budgetUse: settings.budgetUse,
      stock,
      liked,
    }),
    [portions, settings.mode, settings.favoriteStores, productById, settings.budgetCents, settings.budgetUse, stock, liked],
  );

  // Neue Woche → neuer Plan: nach Budget, Angeboten und Vorlieben, ohne die Gerichte der letzten zwei Wochen.
  // Läuft kurz nach dem ersten Anzeigen, damit die Seite nicht auf die Rechnung warten muss.
  const week = now ? toIsoDate(startOfWeek(now)) : null;
  useEffect(() => {
    if (!week || state.planWeek === week || library.length < 7) return;
    const timer = window.setTimeout(() => {
      const previous = [...(state.planWeek ? state.plan : []), ...state.history.flat()];
      // Echte neue Woche (nicht „neu berechnen“): Vorrat fortschreiben, bevor neu geplant wird
      const nextStock = state.planWeek && state.planWeek < week ? rollStock(state.stock, evaluation, state.checked, productById) : undefined;
      const result = optimizePlan(library, { ...planContext, previous, stock: nextStock ? new Map(Object.entries(nextStock)) : stock }, {
        days: 7,
        seed: Number(week.replaceAll("-", "")),
        preferences,
      });
      if (result.plan.length === 7) dispatch({ type: "newWeek", week, plan: result.plan.map((r) => r.id), stock: nextStock });
    }, 50);
    return () => window.clearTimeout(timer);
    // Nur beim Wochenwechsel; Änderungen an Plan oder Einstellungen lösen keinen Neuplan aus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [week, state.planWeek]);
  const fullPlan = useMemo(() => state.plan.map(resolve), [state.plan, resolve]);

  const days = useMemo(
    () => recipes.map((recipe, dayIndex) => ({ dayIndex, recipe, pricing: priceOf(recipe) })),
    [recipes, priceOf],
  );

  const offers = useMemo(
    () => relateOffersToPlan(data.offers, days, settings.favoriteStores),
    [data.offers, days, settings.favoriteStores],
  );

  const importedWeekList = useMemo(() => importedWeeks(data.offers), [data.offers]);
  const importsDue = useMemo(
    () =>
      storesDueForImport({
        favoriteStores: settings.favoriteStores,
        offerLinks: settings.offerLinks,
        importedBefore: data.sources.map((s) => s.provider),
        current: importedWeekList,
      }),
    [settings.favoriteStores, settings.offerLinks, data.sources, importedWeekList],
  );

  const value = useMemo<TellerContextValue | null>(
    () =>
      now
        ? {
            recipes: library,
            recipeById,
            preferences,
            state,
            dispatch,
            now,
            days,
            evaluation,
            offers,
            productById,
            offersPlz: data.plz,
            sources: data.sources,
            importedWeeks: importedWeekList,
            importsDue,
            recipeSources: data.recipeSources,
            aiAvailable: data.aiAvailable,
            aiAutomation: data.aiAutomation,
            weeklyAi: data.weeklyAi,
            backups: data.backups,
            passwordProtected: data.passwordProtected,
            household,
            feed: data.feed,
            priceOf,
            totalOf,
            planContext,
            fullPlan,
          }
        : null,
    [library, recipeById, preferences, state, now, days, evaluation, offers, productById, data.plz, data.sources, importedWeekList, importsDue, data.recipeSources, data.aiAvailable, data.aiAutomation, data.weeklyAi, data.backups, data.passwordProtected, household, data.feed, priceOf, totalOf, planContext, fullPlan],
  );

  return (
    <MotionConfig reducedMotion="user">
      <TellerContext.Provider value={value}>
        {value ? children : <div className="min-h-dvh" aria-busy="true" />}
      </TellerContext.Provider>
    </MotionConfig>
  );
}

export function useTeller(): TellerContextValue {
  const ctx = useContext(TellerContext);
  if (!ctx) throw new Error("useTeller muss innerhalb von <TellerProvider> verwendet werden.");
  return ctx;
}
