"use client";

import { MotionConfig } from "framer-motion";
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState } from "react";
import { createInitialState, parseStoredState, reducer, type Action, type AppState } from "@/lib/app/state";
import type { Recipe } from "@/lib/core/types";
import { PRODUCTS, PRODUCT_BY_ID } from "@/lib/mock/products";
import { DEFAULT_PLAN } from "@/lib/mock/recipes";
import { buildMockOffers } from "@/lib/offers/mock-provider";
import { relateOffersToPlan, type OfferRelation } from "@/lib/offers/plan-relation";
import { evaluatePlan, priceRecipe, type PlanEvaluation, type RecipePricing } from "@/lib/planner/evaluate";
import type { Preferences } from "@/lib/planner/swap";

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
  offers: OfferRelation[];
  priceOf: (recipe: Recipe) => RecipePricing;
  /** Gesamtpreis eines beliebigen Plans im aktuellen Modus (für Tausch/Sparen) */
  totalOf: (plan: readonly Recipe[]) => number;
}

const TellerContext = createContext<TellerContextValue | null>(null);

export function TellerProvider({ children, recipes: library }: { children: React.ReactNode; recipes: Recipe[] }) {
  const [state, dispatch] = useReducer(reducer, DEFAULT_PLAN, createInitialState);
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

  const { settings } = state;
  const recipes = useMemo(
    () => state.plan.slice(0, settings.meals).map(resolve),
    [state.plan, settings.meals, resolve],
  );
  const preferences = useMemo<Preferences>(
    () => ({ diet: settings.diet, exclusions: settings.exclusions }),
    [settings.diet, settings.exclusions],
  );

  const evaluation = useMemo(
    () => evaluatePlan(recipes, settings.persons, settings.mode, settings.favoriteStores, PRODUCT_BY_ID),
    [recipes, settings.persons, settings.mode, settings.favoriteStores],
  );

  const priceOf = useCallback(
    (recipe: Recipe) => priceRecipe(recipe, settings.persons, evaluation.allowedStores, PRODUCT_BY_ID),
    [settings.persons, evaluation.allowedStores],
  );

  const totalOf = useCallback(
    (plan: readonly Recipe[]) =>
      evaluatePlan(plan, settings.persons, settings.mode, settings.favoriteStores, PRODUCT_BY_ID).totalCents,
    [settings.persons, settings.mode, settings.favoriteStores],
  );

  const days = useMemo(
    () => recipes.map((recipe, dayIndex) => ({ dayIndex, recipe, pricing: priceOf(recipe) })),
    [recipes, priceOf],
  );

  const offers = useMemo(() => {
    if (!now) return [];
    const all = buildMockOffers(PRODUCTS, now).filter((o) => settings.favoriteStores.includes(o.store));
    return relateOffersToPlan(all, days);
  }, [now, days, settings.favoriteStores]);

  const value = useMemo<TellerContextValue | null>(
    () =>
      now
        ? { recipes: library, recipeById, preferences, state, dispatch, now, days, evaluation, offers, priceOf, totalOf }
        : null,
    [library, recipeById, preferences, state, now, days, evaluation, offers, priceOf, totalOf],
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
