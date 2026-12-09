import { STORE_IDS, isStoreId, type ShoppingMode, type StoreId } from "@/lib/core/stores";
import type { DietPreference } from "@/lib/planner/swap";

export interface Settings {
  budgetCents: number;
  persons: number;
  /** Anzahl Abendessen pro Woche (ab Montag) */
  meals: number;
  diet: DietPreference;
  favoriteStores: StoreId[];
  plz: string;
  mode: ShoppingMode;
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
}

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
    },
    plan: [...plan],
    checked: {},
    swapCursor: Array(7).fill(0),
    planSeed: 0,
  };
}

export type Action =
  | { type: "setMode"; mode: ShoppingMode }
  | { type: "updateSettings"; patch: Partial<Omit<Settings, "favoriteStores" | "mode">> }
  | { type: "toggleFavorite"; store: StoreId }
  | { type: "setDay"; dayIndex: number; recipeId: string; advanceCursor?: boolean }
  | { type: "setPlan"; plan: string[]; reseed?: boolean }
  | { type: "toggleChecked"; productId: string }
  | { type: "clearChecked" }
  | { type: "replace"; state: AppState };

export const LIMITS = {
  budgetCents: { min: 1000, max: 50_000, step: 500 },
  persons: { min: 1, max: 8 },
  meals: { min: 1, max: 7 },
} as const;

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
    case "clearChecked":
      return { ...state, checked: {} };
    case "replace":
      return action.state;
  }
}

/**
 * Prüft gespeicherten Zustand aus localStorage. Unbekanntes oder Kaputtes wird verworfen.
 * TODO(Etappe 2): auf ein Zod-Schema umstellen, sobald Zod für die Importe ohnehin dazukommt.
 */
export function parseStoredState(raw: unknown, knownRecipeIds: ReadonlySet<string>): AppState | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Partial<AppState>;
  if (s.version !== 1 || !s.settings || !Array.isArray(s.plan) || s.plan.length !== 7) return null;
  if (!s.plan.every((id) => typeof id === "string" && knownRecipeIds.has(id))) return null;
  const st = s.settings as Partial<Settings>;
  const favorites = Array.isArray(st.favoriteStores) ? st.favoriteStores.filter((x) => isStoreId(String(x))) : [];
  if (favorites.length === 0) return null;
  const mode = st.mode === "alle" || (typeof st.mode === "string" && favorites.includes(st.mode as StoreId)) ? st.mode : "alle";
  const diet = st.diet === "vegetarisch" || st.diet === "vegan" ? st.diet : "alles";
  const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
  const base: AppState = {
    version: 1,
    settings: {
      budgetCents: num(st.budgetCents, 6000),
      persons: num(st.persons, 2),
      meals: num(st.meals, 7),
      diet,
      favoriteStores: favorites as StoreId[],
      plz: typeof st.plz === "string" && /^\d{5}$/.test(st.plz) ? st.plz : "10115",
      mode: mode as ShoppingMode,
    },
    plan: s.plan,
    checked: s.checked && typeof s.checked === "object" ? (s.checked as Record<string, true>) : {},
    swapCursor: Array.isArray(s.swapCursor) && s.swapCursor.length === 7 ? s.swapCursor.map((n) => num(n, 0)) : Array(7).fill(0),
    planSeed: num(s.planSeed, 0),
  };
  // Grenzen über den Reducer erzwingen
  return reducer(base, { type: "updateSettings", patch: {} });
}
