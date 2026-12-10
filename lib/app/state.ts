import { z } from "zod";
import { STORE_IDS, type ShoppingMode, type StoreId } from "@/lib/core/stores";
import type { DietPreference } from "@/lib/planner/preferences";
import type { BudgetUse } from "@/lib/planner/score";
import { cleanStock, MAX_STOCK_ENTRIES, type StockMap } from "./stock";

export interface Settings {
  budgetCents: number;
  persons: number;
  /** Anzahl Abendessen pro Woche (ab Montag) */
  meals: number;
  diet: DietPreference;
  favoriteStores: StoreId[];
  plz: string;
  mode: ShoppingMode;
  /** Zutaten, die nicht vorkommen sollen */
  exclusions: string[];
  /** Budget ausschöpfen (auch Fleisch und Teureres) oder möglichst sparen */
  budgetUse: BudgetUse;
  /** Zusätzliche Portionen je Abendessen, die am nächsten Tag als Mittagessen mitgenommen werden */
  lunchPortions: number;
  /** Link zur Angebots- bzw. Prospektseite des eigenen Markts je Kette (für „Angebote übernehmen“) */
  offerLinks: Partial<Record<StoreId, string>>;
}

export interface AppState {
  version: 1;
  settings: Settings;
  /** Rezept-ID je Wochentag (Mo … So) */
  plan: string[];
  /** Abgehakte Produkte der Einkaufsliste */
  checked: Record<string, true>;
  /** Blätter-Position je Tag für „Tauschen“ */
  swapCursor: number[];
  /** Zähler für „Neu planen“ */
  planSeed: number;
  /** Begrüßung beim ersten Start erledigt (eingerichtet oder „Später“) */
  welcomeDone: boolean;
  /** Montag (YYYY-MM-DD) der Woche, für die der Plan berechnet wurde; null = noch nie */
  planWeek: string | null;
  /** Pläne der letzten Wochen (neueste zuerst) – damit sich Gerichte nicht schnell wiederholen */
  history: string[][];
  /** Vorrat zu Hause: Menge je Produkt in g, ml oder Stück */
  stock: StockMap;
  /** Bewertungen: 1 = „Schmeckt uns“, -1 = „Nicht nochmal“ */
  ratings: Record<string, Rating>;
}

export type Rating = 1 | -1;

/** So viele vergangene Wochen meidet der automatische Wochenplan. */
export const HISTORY_WEEKS = 2;

export const DEFAULT_FAVORITES: StoreId[] = ["rewe", "lidl", "aldi", "edeka"];

export function createInitialState(plan: string[]): AppState {
  return {
    version: 1,
    settings: {
      budgetCents: 6000,
      persons: 2,
      meals: 7,
      diet: "alles",
      favoriteStores: [...DEFAULT_FAVORITES],
      plz: "10115",
      mode: "alle",
      exclusions: [],
      budgetUse: "ausschoepfen",
      lunchPortions: 0,
      offerLinks: {},
    },
    plan: [...plan],
    checked: {},
    swapCursor: Array(7).fill(0),
    planSeed: 0,
    welcomeDone: false,
    planWeek: null,
    history: [],
    stock: {},
    ratings: {},
  };
}

export type Action =
  | { type: "setMode"; mode: ShoppingMode }
  | { type: "updateSettings"; patch: Partial<Omit<Settings, "favoriteStores" | "mode" | "offerLinks">> }
  /** Link zur Angebotsseite eines Markts speichern (null = entfernen) */
  | { type: "setOfferLink"; store: StoreId; url: string | null }
  | { type: "toggleFavorite"; store: StoreId }
  | { type: "addExclusion"; word: string }
  | { type: "removeExclusion"; word: string }
  | { type: "setDay"; dayIndex: number; recipeId: string; advanceCursor?: boolean }
  | { type: "setPlan"; plan: string[]; reseed?: boolean }
  | { type: "toggleChecked"; productId: string }
  | { type: "clearChecked" }
  | { type: "finishWelcome" }
  /** Neue Woche: neuer Plan, optional der fortgeschriebene Vorrat (Verbrauch und Reste der Vorwoche) */
  | { type: "newWeek"; week: string; plan: string[]; stock?: StockMap }
  /** Rezept bewerten (null = Bewertung entfernen) */
  | { type: "rateRecipe"; recipeId: string; rating: Rating | null }
  /** Vorrat eines Produkts setzen (null = entfernen) */
  | { type: "setStock"; productId: string; qty: number | null }
  /** Plan der laufenden Woche mit den aktuellen Einstellungen neu berechnen lassen (z. B. nach Budget-Änderung) */
  | { type: "requestReplan" }
  | { type: "replace"; state: AppState };

export const LIMITS = {
  budgetCents: { min: 1000, max: 50_000, step: 500 },
  persons: { min: 1, max: 8 },
  meals: { min: 1, max: 7 },
  lunchPortions: { min: 0, max: 8 },
} as const;

/** So viele Portionen werden je Abendessen gekocht (Personen + Reste fürs Mittagessen). */
export function cookingPortions(settings: Pick<Settings, "persons" | "lunchPortions">): number {
  return settings.persons + settings.lunchPortions;
}

/** Nur https-Links bis 500 Zeichen; liefert die bereinigte Adresse oder null. */
export function cleanOfferLink(value: string | undefined): string | null {
  if (!value || value.length > 500) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "setMode": {
      if (action.mode !== "alle" && !state.settings.favoriteStores.includes(action.mode)) return state;
      return { ...state, settings: { ...state.settings, mode: action.mode } };
    }
    case "updateSettings": {
      const next = { ...state.settings, ...action.patch };
      next.budgetCents = clamp(Math.round(next.budgetCents), LIMITS.budgetCents.min, LIMITS.budgetCents.max);
      next.persons = clamp(Math.round(next.persons), LIMITS.persons.min, LIMITS.persons.max);
      next.meals = clamp(Math.round(next.meals), LIMITS.meals.min, LIMITS.meals.max);
      next.lunchPortions = clamp(Math.round(next.lunchPortions), LIMITS.lunchPortions.min, LIMITS.lunchPortions.max);
      return { ...state, settings: next };
    }
    case "toggleFavorite": {
      const { favoriteStores, mode } = state.settings;
      const has = favoriteStores.includes(action.store);
      if (has && favoriteStores.length === 1) return state; // mindestens ein Laden
      const next = has
        ? favoriteStores.filter((s) => s !== action.store)
        : STORE_IDS.filter((s) => s === action.store || favoriteStores.includes(s));
      const nextMode = mode !== "alle" && !next.includes(mode) ? "alle" : mode;
      return { ...state, settings: { ...state.settings, favoriteStores: next, mode: nextMode } };
    }
    case "addExclusion": {
      const word = action.word.trim().replace(/\s+/g, " ").slice(0, 40);
      const exists = state.settings.exclusions.some((w) => w.toLowerCase() === word.toLowerCase());
      if (word.length < 2 || exists || state.settings.exclusions.length >= 20) return state;
      return { ...state, settings: { ...state.settings, exclusions: [...state.settings.exclusions, word] } };
    }
    case "removeExclusion":
      return {
        ...state,
        settings: { ...state.settings, exclusions: state.settings.exclusions.filter((w) => w !== action.word) },
      };
    case "setDay": {
      if (action.dayIndex < 0 || action.dayIndex >= state.plan.length) return state;
      const plan = [...state.plan];
      plan[action.dayIndex] = action.recipeId;
      const swapCursor = [...state.swapCursor];
      if (action.advanceCursor) swapCursor[action.dayIndex] += 1;
      return { ...state, plan, swapCursor };
    }
    case "setPlan":
      return {
        ...state,
        plan: [...action.plan],
        planSeed: action.reseed ? state.planSeed + 1 : state.planSeed,
        swapCursor: Array(7).fill(0),
      };
    case "toggleChecked": {
      const checked = { ...state.checked };
      if (checked[action.productId]) delete checked[action.productId];
      else checked[action.productId] = true;
      return { ...state, checked };
    }
    case "setOfferLink": {
      const offerLinks = { ...state.settings.offerLinks };
      const url = action.url === null ? null : cleanOfferLink(action.url);
      if (url) offerLinks[action.store] = url;
      else if (action.url === null) delete offerLinks[action.store];
      else return state;
      return { ...state, settings: { ...state.settings, offerLinks } };
    }
    case "clearChecked":
      return { ...state, checked: {} };
    case "finishWelcome":
      return state.welcomeDone ? state : { ...state, welcomeDone: true };
    case "requestReplan":
      return state.planWeek === null ? state : { ...state, planWeek: null };
    case "newWeek": {
      if (state.planWeek === action.week || action.plan.length !== 7) return state;
      // Erster automatischer Plan: der Startplan zählt nicht als „schon gegessen“
      const history = state.planWeek ? [state.plan, ...state.history].slice(0, HISTORY_WEEKS) : state.history;
      return {
        ...state,
        plan: [...action.plan],
        planWeek: action.week,
        history,
        checked: {},
        swapCursor: Array(7).fill(0),
        stock: action.stock ? cleanStock(action.stock) : state.stock,
      };
    }
    case "rateRecipe": {
      const ratings = { ...state.ratings };
      if (action.rating === null) delete ratings[action.recipeId];
      else if (action.recipeId.length <= 200 && Object.keys(ratings).length < 1000) ratings[action.recipeId] = action.rating;
      else return state;
      return { ...state, ratings };
    }
    case "setStock": {
      const stock = { ...state.stock };
      if (action.qty === null || action.qty <= 0) delete stock[action.productId];
      else if (!(action.productId in stock) && Object.keys(stock).length >= MAX_STOCK_ENTRIES) return state;
      else stock[action.productId] = action.qty;
      return { ...state, stock: cleanStock(stock) };
    }
    case "replace":
      return action.state;
  }
}

export const StoredStateSchema = z.object({
  version: z.literal(1),
  settings: z.object({
    budgetCents: z.number().catch(6000),
    persons: z.number().catch(2),
    meals: z.number().catch(7),
    diet: z.enum(["alles", "vegetarisch", "vegan"]).catch("alles"),
    favoriteStores: z.array(z.enum(STORE_IDS)).min(1).catch([...DEFAULT_FAVORITES]),
    plz: z.string().regex(/^\d{5}$/).catch("10115"),
    mode: z.union([z.literal("alle"), z.enum(STORE_IDS)]).catch("alle"),
    exclusions: z.array(z.string().max(40)).max(20).catch([]),
    budgetUse: z.enum(["ausschoepfen", "sparen"]).catch("ausschoepfen"),
    lunchPortions: z.number().catch(0),
    offerLinks: z
      .partialRecord(z.enum(STORE_IDS), z.string())
      .catch({})
      .transform((links) =>
        Object.fromEntries(Object.entries(links).flatMap(([k, v]) => (cleanOfferLink(v) ? [[k, cleanOfferLink(v)]] : []))),
      ),
  }),
  plan: z.array(z.string()).length(7),
  checked: z.record(z.string(), z.literal(true)).catch({}),
  swapCursor: z.array(z.number()).length(7).catch(Array(7).fill(0)),
  planSeed: z.number().catch(0),
  // Gespeicherter Zustand ohne das Feld stammt von jemandem, der Teller schon nutzt: keine Begrüßung mehr.
  welcomeDone: z.boolean().catch(true),
  // Ohne Feld (ältere Version): einmal neu planen, damit nicht jede Woche dasselbe kommt
  planWeek: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .catch(null),
  history: z.array(z.array(z.string()).max(7)).max(HISTORY_WEEKS).catch([]),
  stock: z.record(z.string(), z.number()).catch({}).transform(cleanStock),
  ratings: z
    .record(z.string().max(200), z.unknown())
    .catch({})
    .transform((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v === 1 || v === -1)) as Record<string, Rating>),
});

/**
 * Prüft gespeicherten Zustand aus localStorage mit Zod. Kaputtes wird verworfen,
 * einzelne ungültige Felder fallen auf Standardwerte zurück. Nicht mehr vorhandene
 * Rezepte im Plan werden durch den Standardplan ersetzt.
 */
export function parseStoredState(
  raw: unknown,
  knownRecipeIds: ReadonlySet<string>,
  fallbackPlan: readonly string[],
): AppState | null {
  const parsed = StoredStateSchema.safeParse(raw);
  if (!parsed.success) return null;
  const s = parsed.data;
  const mode: ShoppingMode = s.settings.mode === "alle" || s.settings.favoriteStores.includes(s.settings.mode) ? s.settings.mode : "alle";
  const plan = s.plan.map((id, i) => (knownRecipeIds.has(id) ? id : fallbackPlan[i]));
  const base: AppState = { ...s, settings: { ...s.settings, mode }, plan };
  // Grenzen über den Reducer erzwingen
  return reducer(base, { type: "updateSettings", patch: {} });
}
