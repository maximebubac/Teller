import { AISLE_ORDER, type AisleId, type Product, type Recipe } from "@/lib/core/types";
import { STORE_IDS, STORE_LABEL, type ShoppingMode, type StoreId } from "@/lib/core/stores";
import { plannerConfig, type PlannerConfig } from "./config";

/**
 * Bepreist einen Wochenplan für eine Menge erlaubter Läden.
 * Reines TypeScript ohne React – Grundlage für Budget, Einkaufsliste und Rezeptpreise.
 */

export type ProductLookup = ReadonlyMap<string, Product>;

export interface PriceChoice {
  store: StoreId;
  /** Bezahlter Preis pro Packung (Angebot, falls vorhanden) */
  packCents: number;
  /** Packungsgröße in Basiseinheit – beim Angebot ggf. abweichend vom Katalog */
  packAmount: number;
  packLabel: string;
  /** Normalpreis für dieselbe Packungsgröße */
  regularCents: number;
  isOffer: boolean;
  estimated: boolean;
}

export function priceAt(product: Product, store: StoreId): PriceChoice | null {
  const price = product.prices[store];
  if (!price) return null;
  const offerAmount = price.offerPack?.amount ?? product.pack.amount;
  const regularForOfferPack = Math.round((price.regularCents / product.pack.amount) * offerAmount);
  const isOffer = price.offerCents !== undefined && price.offerCents < regularForOfferPack;
  if (!isOffer) {
    return {
      store,
      packCents: price.regularCents,
      packAmount: product.pack.amount,
      packLabel: product.pack.label,
      regularCents: price.regularCents,
      isOffer: false,
      estimated: Boolean(price.estimated),
    };
  }
  return {
    store,
    packCents: price.offerCents!,
    packAmount: offerAmount,
    packLabel: price.offerPack?.label ?? product.pack.label,
    regularCents: regularForOfferPack,
    isOffer: true,
    estimated: false,
  };
}

/** Kosten für eine benötigte Menge (ganze Packungen) – ohne Menge: Grundpreis */
function costFor(choice: PriceChoice, needed?: number): number {
  if (needed === undefined) return choice.packCents / choice.packAmount;
  return packsNeeded(needed, choice.packAmount) * choice.packCents;
}

/**
 * Günstigster Laden innerhalb der erlaubten Läden. Mit `needed` zählen die tatsächlichen
 * Kosten in ganzen Packungen, sonst der Grundpreis. Gleichstand: erster Laden.
 */
export function cheapestIn(product: Product, stores: readonly StoreId[], needed?: number): PriceChoice | null {
  let best: PriceChoice | null = null;
  for (const store of stores) {
    const choice = priceAt(product, store);
    if (choice && (!best || costFor(choice, needed) < costFor(best, needed))) best = choice;
  }
  return best;
}

export function packsNeeded(needed: number, packAmount: number): number {
  if (needed <= 0) return 0;
  // Toleranz gegen Gleitkomma-Reste (0.2 + 0.1 …)
  return Math.ceil(needed / packAmount - 1e-9);
}

export function quantityLabel(product: Product, packs: number, choice?: Pick<PriceChoice, "packAmount" | "packLabel">): string {
  const catalogPack = !choice || choice.packAmount === product.pack.amount;
  const label = choice?.packLabel ?? product.pack.label;
  if (packs === 1) return label;
  if (catalogPack && product.pack.noun) return `${packs} ${product.pack.noun[1]}`;
  return `${packs} × ${label}`;
}

export interface ListItem {
  productId: string;
  name: string;
  aisle: AisleId;
  store: StoreId;
  packs: number;
  quantityLabel: string;
  /** Benötigte Menge und Packungsgröße in Basiseinheit (für Reste-Bewertung) */
  neededQty: number;
  packAmount: number;
  totalCents: number;
  /** Ersparnis gegenüber dem Normalpreis im selben Laden */
  savedCents: number;
  isOffer: boolean;
  estimated: boolean;
  recipeIds: string[];
}

export interface MissingItem {
  productId: string;
  name: string;
  recipeIds: string[];
}

/** Zutat ohne Preis-Zuordnung – muss trotzdem eingekauft werden */
export interface ExtraItem {
  key: string;
  name: string;
  amountText: string;
  recipeIds: string[];
}

/** Vorrat zu Hause: Menge je Produkt in Basiseinheit (g, ml, Stück) */
export type Stock = ReadonlyMap<string, number>;

/** Was der Plan aus dem Vorrat nimmt */
export interface StockUse {
  productId: string;
  name: string;
  /** Aus dem Vorrat genommen */
  usedQty: number;
  /** Bedarf des Plans insgesamt */
  neededQty: number;
  unit: "g" | "ml" | "stk";
  /** Vorrat deckt den ganzen Bedarf – nichts zu kaufen */
  complete: boolean;
  recipeIds: string[];
}

export interface PlanEvaluation {
  /** Genutzte Läden in Routen-Reihenfolge */
  stores: StoreId[];
  /** Läden, die für Preise in Frage kamen (für Rezepte außerhalb des Plans) */
  allowedStores: StoreId[];
  totalCents: number;
  savedCents: number;
  items: ListItem[];
  missing: MissingItem[];
  /** Zutaten ohne Preis (noch keinem Produkt zugeordnet) */
  extras: ExtraItem[];
  /** Aus dem Vorrat genommen (wird nicht gekauft bzw. nur der Rest) */
  fromStock: StockUse[];
  estimated: boolean;
}

function scaleFactor(recipe: Recipe, persons: number): number {
  return persons / recipe.servings;
}

/** Summiert den Bedarf je Produkt über alle Rezepte (geteilte Zutaten = eine Packung). */
export function aggregateNeeds(
  recipes: readonly Recipe[],
  persons: number,
): Map<string, { qty: number; recipeIds: string[] }> {
  const needs = new Map<string, { qty: number; recipeIds: string[] }>();
  for (const recipe of recipes) {
    const factor = scaleFactor(recipe, persons);
    for (const ing of recipe.ingredients) {
      if (ing.pantry || !ing.productId) continue;
      const entry = needs.get(ing.productId) ?? { qty: 0, recipeIds: [] };
      entry.qty += ing.baseQty * factor;
      if (!entry.recipeIds.includes(recipe.id)) entry.recipeIds.push(recipe.id);
      needs.set(ing.productId, entry);
    }
  }
  return needs;
}

const qtyFormat = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });

function formatQty(value: number): string {
  return qtyFormat.format(value);
}

/** Sammelt Zutaten ohne Produkt (und ohne Vorrat) – gleichnamige werden zusammengefasst. */
export function collectExtras(recipes: readonly Recipe[], persons: number): ExtraItem[] {
  const extras = new Map<string, ExtraItem & { sum: number | null; unit: string }>();
  for (const recipe of recipes) {
    const factor = scaleFactor(recipe, persons);
    for (const ing of recipe.ingredients) {
      if (ing.pantry || ing.productId) continue;
      const key = `${ing.name.toLowerCase()}|${ing.unit}`;
      const amount = ing.amountMax ?? ing.amount;
      const entry = extras.get(key) ?? { key, name: ing.name, amountText: "", recipeIds: [], sum: 0, unit: ing.unit };
      entry.sum = entry.sum === null || amount === null ? null : entry.sum + amount * factor;
      if (!entry.recipeIds.includes(recipe.id)) entry.recipeIds.push(recipe.id);
      extras.set(key, entry);
    }
  }
  return [...extras.values()].map(({ sum, unit, ...e }) => ({
    ...e,
    amountText: sum === null || sum === 0 ? "" : [formatQty(sum), unit].filter(Boolean).join(" "),
  }));
}

type Needs = ReturnType<typeof aggregateNeeds>;

/** Zieht den Vorrat vom Bedarf ab. */
export function applyStock(needs: Needs, stock?: Stock): { rest: Needs; used: Omit<StockUse, "name" | "unit">[] } {
  if (!stock || stock.size === 0) return { rest: needs, used: [] };
  const rest: Needs = new Map();
  const used: Omit<StockUse, "name" | "unit">[] = [];
  for (const [productId, need] of needs) {
    const have = stock.get(productId) ?? 0;
    const take = Math.min(have, need.qty);
    if (take > 1e-9) {
      used.push({ productId, usedQty: take, neededQty: need.qty, complete: take >= need.qty - 1e-9, recipeIds: need.recipeIds });
    }
    if (need.qty - take > 1e-9) rest.set(productId, { ...need, qty: need.qty - take });
  }
  return { rest, used };
}

export function evaluateForStores(
  recipes: readonly Recipe[],
  persons: number,
  stores: readonly StoreId[],
  products: ProductLookup,
  prepared: { rest: Needs; used: Omit<StockUse, "name" | "unit">[] } = { rest: aggregateNeeds(recipes, persons), used: [] },
): PlanEvaluation {
  const needs = prepared.rest;
  const items: ListItem[] = [];
  const missing: MissingItem[] = [];

  for (const [productId, need] of needs) {
    const product = products.get(productId);
    if (!product) {
      missing.push({ productId, name: productId, recipeIds: need.recipeIds });
      continue;
    }
    const choice = cheapestIn(product, stores, need.qty);
    if (!choice) {
      missing.push({ productId, name: product.name, recipeIds: need.recipeIds });
      continue;
    }
    const packs = packsNeeded(need.qty, choice.packAmount);
    items.push({
      productId,
      name: product.name,
      aisle: product.aisle,
      store: choice.store,
      packs,
      quantityLabel: quantityLabel(product, packs, choice),
      neededQty: need.qty,
      packAmount: choice.packAmount,
      totalCents: packs * choice.packCents,
      savedCents: choice.isOffer ? packs * (choice.regularCents - choice.packCents) : 0,
      isOffer: choice.isOffer,
      estimated: choice.estimated,
      recipeIds: need.recipeIds,
    });
  }

  // Route: Laden mit den meisten Artikeln zuerst
  const counts = new Map<StoreId, number>();
  for (const item of items) counts.set(item.store, (counts.get(item.store) ?? 0) + 1);
  const route = [...counts.keys()].sort(
    (a, b) => counts.get(b)! - counts.get(a)! || STORE_IDS.indexOf(a) - STORE_IDS.indexOf(b),
  );

  items.sort(
    (a, b) =>
      route.indexOf(a.store) - route.indexOf(b.store) ||
      AISLE_ORDER[a.aisle] - AISLE_ORDER[b.aisle] ||
      a.name.localeCompare(b.name, "de"),
  );

  return {
    stores: route,
    allowedStores: [...stores],
    totalCents: items.reduce((sum, i) => sum + i.totalCents, 0),
    savedCents: items.reduce((sum, i) => sum + i.savedCents, 0),
    items,
    missing,
    extras: collectExtras(recipes, persons),
    fromStock: prepared.used.flatMap((u) => {
      const product = products.get(u.productId);
      return product ? [{ ...u, name: product.name, unit: product.pack.unit }] : [];
    }),
    estimated: items.some((i) => i.estimated),
  };
}

/** Alle Teilmengen der Größe 1…k (Reihenfolge der Eingabe bleibt erhalten). */
export function storeCombinations(stores: readonly StoreId[], maxSize: number): StoreId[][] {
  const result: StoreId[][] = [];
  const walk = (start: number, current: StoreId[]) => {
    if (current.length > 0) result.push([...current]);
    if (current.length === maxSize) return;
    for (let i = start; i < stores.length; i++) walk(i + 1, [...current, stores[i]]);
  };
  walk(0, []);
  return result;
}

/**
 * Schnelle Bewertung einer Ladenkombination (nur Summe, fehlende Artikel, genutzte Läden) –
 * dieselbe Rechnung wie `evaluateForStores`, aber ohne Liste. Der Planer ruft das tausendfach auf.
 */
function combinationScore(
  needs: Needs,
  stores: readonly StoreId[],
  products: ProductLookup,
  config: PlannerConfig,
): { score: number; storeCount: number } {
  let total = 0;
  let missing = 0;
  const used = new Set<StoreId>();
  for (const [productId, need] of needs) {
    const product = products.get(productId);
    const choice = product ? cheapestIn(product, stores, need.qty) : null;
    if (!choice) {
      missing++;
      continue;
    }
    total += packsNeeded(need.qty, choice.packAmount) * choice.packCents;
    used.add(choice.store);
  }
  const score =
    total + Math.max(0, used.size - 1) * config.extraStorePenaltyCents + missing * config.missingItemPenaltyCents;
  return { score, storeCount: used.size };
}

/**
 * Wertet den Plan im gewählten Einkaufsmodus aus.
 * - „alle“: günstigste Kombination aus höchstens `maxStores` Lieblingsläden
 * - Laden-ID: ausschließlich Preise dieses Ladens
 */
export function evaluatePlan(
  recipes: readonly Recipe[],
  persons: number,
  mode: ShoppingMode,
  favoriteStores: readonly StoreId[],
  products: ProductLookup,
  config: PlannerConfig = plannerConfig,
  stock?: Stock,
): PlanEvaluation {
  const prepared = applyStock(aggregateNeeds(recipes, persons), stock);
  if (mode !== "alle") return evaluateForStores(recipes, persons, [mode], products, prepared);

  const needs = prepared.rest;
  let best: StoreId[] | null = null;
  let bestScore = Infinity;
  let bestStores = Infinity;
  for (const combo of storeCombinations(favoriteStores, config.maxStores)) {
    const { score, storeCount } = combinationScore(needs, combo, products, config);
    if (score < bestScore || (score === bestScore && storeCount < bestStores)) {
      best = combo;
      bestScore = score;
      bestStores = storeCount;
    }
  }
  return evaluateForStores(recipes, persons, best ?? [], products, prepared);
}

export interface IngredientPrice {
  cents: number | null;
  store?: StoreId;
  isOffer: boolean;
  estimated: boolean;
  pantry: boolean;
  unavailable: boolean;
  /** Noch keinem Produkt zugeordnet – kein Preis */
  unmatched: boolean;
}

export interface RecipePricing {
  recipeId: string;
  /** Anteilige Kosten der verwendeten Mengen */
  totalCents: number;
  perPortionCents: number;
  hasOffer: boolean;
  offerCount: number;
  estimated: boolean;
  missingCount: number;
  /** Zutaten ohne Preis – Gesamtpreis ist dann eine Untergrenze */
  unmatchedCount: number;
  ingredients: IngredientPrice[];
}

/** Anteilige Rezeptkosten (verbrauchte Menge × Packungspreis / Packungsgröße). */
export function priceRecipe(
  recipe: Recipe,
  persons: number,
  stores: readonly StoreId[],
  products: ProductLookup,
): RecipePricing {
  const factor = scaleFactor(recipe, persons);
  const ingredients: IngredientPrice[] = recipe.ingredients.map((ing) => {
    if (ing.pantry) {
      return { cents: null, isOffer: false, estimated: false, pantry: true, unavailable: false, unmatched: false };
    }
    if (!ing.productId) {
      return { cents: null, isOffer: false, estimated: false, pantry: false, unavailable: false, unmatched: true };
    }
    const product = products.get(ing.productId);
    const choice = product ? cheapestIn(product, stores) : null;
    if (!product || !choice) {
      return { cents: null, isOffer: false, estimated: false, pantry: false, unavailable: true, unmatched: false };
    }
    return {
      cents: Math.round(((ing.baseQty * factor) / choice.packAmount) * choice.packCents),
      store: choice.store,
      isOffer: choice.isOffer,
      estimated: choice.estimated || Boolean(ing.qtyEstimated),
      pantry: false,
      unavailable: false,
      unmatched: false,
    };
  });

  const totalCents = ingredients.reduce((sum, i) => sum + (i.cents ?? 0), 0);
  const offerCount = ingredients.filter((i) => i.isOffer).length;
  return {
    recipeId: recipe.id,
    totalCents,
    perPortionCents: Math.round(totalCents / Math.max(1, persons)),
    hasOffer: offerCount > 0,
    offerCount,
    estimated: ingredients.some((i) => i.estimated),
    missingCount: ingredients.filter((i) => i.unavailable).length,
    unmatchedCount: ingredients.filter((i) => i.unmatched).length,
    ingredients,
  };
}

/** Kosten für Vergleiche (Tauschen, Ernährung): Rezepte mit fehlenden Zutaten landen hinten. */
export function comparableCost(pricing: RecipePricing, config: PlannerConfig = plannerConfig): number {
  return pricing.totalCents + (pricing.missingCount + pricing.unmatchedCount) * config.missingItemPenaltyCents;
}

/** Preis ist unsicher (geschätzt, fehlende Artikel oder Zutaten ohne Preis) → „≈“ anzeigen */
export function isApproximate(pricing: RecipePricing): boolean {
  return pricing.estimated || pricing.missingCount > 0 || pricing.unmatchedCount > 0;
}

/** „bei Edeka“ bzw. in der günstigsten Kombi die tatsächlich genutzten Läden */
export function storesText(pricing: RecipePricing, mode: ShoppingMode): string | null {
  if (mode !== "alle") return `bei ${STORE_LABEL[mode]}`;
  const stores = [...new Set(pricing.ingredients.flatMap((i) => (i.store && !i.pantry ? [i.store] : [])))] as StoreId[];
  if (stores.length === 0) return null;
  return stores.length <= 2 ? `bei ${stores.map((s) => STORE_LABEL[s]).join(" + ")}` : `in ${stores.length} Läden`;
}
