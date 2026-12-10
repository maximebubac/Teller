import type { CatalogProduct, Ingredient } from "@/lib/core/types";
import { DESCRIPTORS, INGREDIENTS, type IngredientInfo } from "./ingredient-knowledge";
import type { ParsedIngredient } from "./ingredient-parser";
import { CONTAINER_UNITS, VOLUME_TO_ML, WEIGHT_TO_G } from "./units";

/** Zuordnungen unter dieser Sicherheit werden nicht automatisch verknüpft. */
export const MATCH_THRESHOLD = 0.7;

/** Vorsilben, die die Bedeutung ändern („Sojahack“ ist kein Hackfleisch). */
const MEANING_PREFIXES = [
  "soja", "veggie", "vegan", "vegetarisch", "glas", "kokos", "mandel", "hafer", "milch", "reis", "kartoffel",
  "nudel", "erbsen", "tofu", "seitan", "linsen",
];

const ALIAS_INDEX = new Map<string, IngredientInfo>();
for (const info of INGREDIENTS) for (const alias of info.aliases) ALIAS_INDEX.set(alias, info);
const ALIASES_BY_LENGTH = [...ALIAS_INDEX.keys()].sort((a, b) => b.length - a.length);

export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[„“"'’`´®™*]/g, "")
    .replace(/[.:;!?]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function stripDescriptors(name: string): string {
  return name
    .split(" ")
    .filter((t) => !DESCRIPTORS.has(t))
    .join(" ")
    .trim();
}

function singularCandidates(word: string): string[] {
  const out: string[] = [];
  for (const suffix of ["en", "n", "e", "s"]) if (word.length > 4 && word.endsWith(suffix)) out.push(word.slice(0, -suffix.length));
  return out;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

function similarity(a: string, b: string): number {
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length, 1);
}

export interface IngredientMatch {
  info: IngredientInfo;
  confidence: number;
  method: "exakt" | "ohne-zusatz" | "singular" | "enthalten" | "ähnlich";
}

/** Ordnet einen Zutatennamen der Wissensbasis zu – mit Konfidenz 0…1. */
export function matchIngredient(name: string): IngredientMatch | null {
  const full = normalizeName(name);
  if (!full) return null;
  const exact = ALIAS_INDEX.get(full);
  if (exact) return { info: exact, confidence: 1, method: "exakt" };

  const stripped = stripDescriptors(full) || full;
  const strippedHit = ALIAS_INDEX.get(stripped);
  if (strippedHit) return { info: strippedHit, confidence: 0.95, method: "ohne-zusatz" };

  for (const candidate of singularCandidates(stripped)) {
    const hit = ALIAS_INDEX.get(candidate);
    if (hit) return { info: hit, confidence: 0.9, method: "singular" };
  }

  // Enthalten: ganzes Wort („würziger Feta“) oder Wortende eines Kompositums („Hokkaidokürbis“)
  const tokens = stripped.split(/[\s-]+/);
  for (const alias of ALIASES_BY_LENGTH) {
    const aliasTokens = alias.split(/[\s-]+/);
    const n = aliasTokens.length;
    for (let i = 0; i + n <= tokens.length; i++) {
      if (aliasTokens.every((t, j) => tokens[i + j] === t)) {
        return { info: ALIAS_INDEX.get(alias)!, confidence: n > 1 ? 0.9 : 0.85, method: "enthalten" };
      }
    }
    if (n === 1 && alias.length >= 4) {
      const hit = tokens.find((t) => t.length > alias.length && t.endsWith(alias));
      if (hit && !MEANING_PREFIXES.some((p) => hit.startsWith(p))) {
        return { info: ALIAS_INDEX.get(alias)!, confidence: 0.8, method: "enthalten" };
      }
    }
  }

  // Ähnlich: Tippfehler und Schreibvarianten („Zuchini“)
  let best: IngredientMatch | null = null;
  for (const alias of ALIASES_BY_LENGTH) {
    const score = similarity(stripped, alias);
    if (score >= 0.84 && (!best || score * 0.9 > best.confidence)) {
      best = { info: ALIAS_INDEX.get(alias)!, confidence: Math.round(score * 0.9 * 100) / 100, method: "ähnlich" };
    }
  }
  return best;
}

/** Rechnet eine Rezeptmenge in die Basiseinheit des Produkts um; null = nicht möglich. */
export function toBaseQty(amount: number, unit: string, info: IngredientInfo, product: CatalogProduct): number | null {
  const special = info.unitAmounts?.[unit];
  if (unit && special !== undefined) return amount * special;
  if (!unit || unit === "Stück") {
    if (info.pieceAmount !== undefined) return amount * info.pieceAmount;
    return product.pack.unit === "stk" ? amount : null;
  }
  if (CONTAINER_UNITS.has(unit)) return amount * product.pack.amount;

  const density = info.gramsPerMl ?? 1;
  const grams = WEIGHT_TO_G[unit] !== undefined ? amount * WEIGHT_TO_G[unit] : null;
  const ml = VOLUME_TO_ML[unit] !== undefined ? amount * VOLUME_TO_ML[unit] : null;
  switch (product.pack.unit) {
    case "g":
      return grams ?? (ml !== null ? ml * density : null);
    case "ml":
      return ml ?? (grams !== null ? grams / density : null);
    case "stk": {
      const perGram = info.unitAmounts?.g;
      if (perGram === undefined) return null;
      if (grams !== null) return grams * perGram;
      return ml !== null ? ml * density * perGram : null;
    }
  }
}

export type ProductLookup = ReadonlyMap<string, CatalogProduct>;

/** Macht aus einer geparsten Zeile eine planbare Zutat (Produkt, Basismenge, Vorrat). */
export function normalizeIngredient(parsed: ParsedIngredient, products: ProductLookup): Ingredient {
  // Kompakte Objekte: nur gesetzte Felder (gleiche Form wie aus der Datenbank gelesen)
  const base: Ingredient = { amount: parsed.amount, unit: parsed.unit, name: parsed.name, baseQty: 0 };
  if (parsed.amountMax !== null) base.amountMax = parsed.amountMax;
  if (parsed.note) base.note = parsed.note;
  base.raw = parsed.raw;

  const match = matchIngredient(parsed.name);
  if (!match || match.confidence < MATCH_THRESHOLD) {
    return { ...base, matchConfidence: match?.confidence ?? 0 };
  }
  const { info, confidence } = match;
  if (info.pantry) return { ...base, pantry: true, matchConfidence: confidence };

  const product = info.productId ? products.get(info.productId) : undefined;
  if (!product) return { ...base, matchConfidence: confidence };

  // Für den Einkauf zählt bei Spannen die obere Menge.
  const amount = parsed.amountMax ?? parsed.amount;
  const converted = amount !== null ? toBaseQty(amount, parsed.unit, info, product) : null;
  const baseQty = converted ?? info.pieceAmount ?? product.pack.amount;
  const result: Ingredient = {
    ...base,
    productId: product.id,
    baseQty: Math.round(baseQty * 1000) / 1000,
    matchConfidence: confidence,
  };
  if (converted === null) result.qtyEstimated = true;
  return result;
}
