import type { Recipe } from "@/lib/core/types";
import type { ShoppingMode, StoreId } from "@/lib/core/stores";
import { plannerConfig, type PlannerConfig } from "./config";
import { evaluatePlan, type PlanEvaluation, type ProductLookup, type Stock } from "./evaluate";

/**
 * Bewertungsfunktion des Planers – kleiner ist besser, Einheit Cent.
 * Rein funktional: dieselben Eingaben ergeben immer dieselbe Bewertung.
 */

export interface PlanContext {
  persons: number;
  mode: ShoppingMode;
  favoriteStores: readonly StoreId[];
  products: ProductLookup;
  budgetCents: number;
  /** „ausschoepfen“ (Standard): Budget möglichst nutzen · „sparen“: so günstig wie möglich */
  budgetUse?: BudgetUse;
  config?: PlannerConfig;
  /** Bisheriger Plan („Neu planen“ soll Neues bringen) */
  previous?: readonly string[];
  /** Plan, der möglichst erhalten bleiben soll („Günstiger“) – je Tag die Rezept-ID */
  keep?: readonly string[];
  /** Vorrat zu Hause (Basiseinheit je Produkt) */
  stock?: Stock;
  /** Mit „Schmeckt uns“ bewertete Rezepte */
  liked?: ReadonlySet<string>;
}

export type BudgetUse = "ausschoepfen" | "sparen";

export interface ScoreBreakdown {
  costCents: number;
  overBudgetCents: number;
  /** „Ausschöpfen“: so viel fehlt bis zum Zielwert */
  underTargetCents: number;
  offers: number;
  shared: number;
  /** Produkte, die aus dem Vorrat kommen */
  stockUsed: number;
  /** Lieblingsrezepte im Plan */
  liked: number;
  wasteCents: number;
  extraStores: number;
  adjacentSameKind: number;
  repeatedKind: number;
  /** Gerichte über dem ersten je Hauptzutaten-Gruppe (Rind, Geflügel …) */
  sameProtein: number;
  /** davon ab dem dritten Gericht einer Gruppe */
  sameProteinExtra: number;
  unmatched: number;
  missing: number;
  fromPrevious: number;
  changed: number;
}

export interface PlanScore {
  score: number;
  breakdown: ScoreBreakdown;
  evaluation: PlanEvaluation;
}

export function scorePlan(plan: readonly Recipe[], ctx: PlanContext): PlanScore {
  const config = ctx.config ?? plannerConfig;
  const w = config.weights;
  const evaluation = evaluatePlan(plan, ctx.persons, ctx.mode, ctx.favoriteStores, ctx.products, config, ctx.stock);

  const offers = evaluation.items.filter((i) => i.isOffer).length;
  const shared = evaluation.items.filter((i) => i.recipeIds.length >= 2).length;
  const wasteCents = evaluation.items.reduce((sum, i) => {
    const leftover = i.packs * i.packAmount - i.neededQty;
    return sum + Math.max(0, leftover / i.packAmount) * (i.totalCents / Math.max(1, i.packs));
  }, 0);

  let adjacentSameKind = 0;
  const kindCount = new Map<string, number>();
  plan.forEach((r, i) => {
    if (i > 0 && plan[i - 1].kind === r.kind) adjacentSameKind++;
    kindCount.set(r.kind, (kindCount.get(r.kind) ?? 0) + 1);
  });
  const repeatedKind = [...kindCount.values()].reduce((s, n) => s + Math.max(0, n - 2), 0);
  let sameProtein = 0;
  let sameProteinExtra = 0;
  for (const ids of Object.values(config.proteinGroups)) {
    const n = plan.filter((r) => r.ingredients.some((i) => i.productId && ids.includes(i.productId))).length;
    sameProtein += Math.max(0, n - 1);
    sameProteinExtra += Math.max(0, n - 2);
  }
  const unmatched = plan.reduce((s, r) => s + r.ingredients.filter((i) => !i.pantry && !i.productId).length, 0);
  const previous = new Set(ctx.previous ?? []);
  const fromPrevious = plan.filter((r) => previous.has(r.id)).length;
  const changed = ctx.keep ? plan.filter((r, i) => ctx.keep![i] !== r.id).length : 0;

  const breakdown: ScoreBreakdown = {
    costCents: evaluation.totalCents,
    overBudgetCents: Math.max(0, evaluation.totalCents - ctx.budgetCents),
    underTargetCents: Math.max(0, Math.round(ctx.budgetCents * config.budgetTargetShare) - evaluation.totalCents),
    offers,
    shared,
    stockUsed: evaluation.fromStock.length,
    liked: ctx.liked ? plan.filter((r) => ctx.liked!.has(r.id)).length : 0,
    wasteCents: Math.round(wasteCents),
    extraStores: Math.max(0, evaluation.stores.length - 1),
    adjacentSameKind,
    repeatedKind,
    sameProtein,
    sameProteinExtra,
    unmatched,
    missing: evaluation.missing.length,
    fromPrevious,
    changed,
  };

  // Sparen: jeder Cent zählt. Ausschöpfen: Abstand zum Zielwert zählt, Kosten darüber nur leicht.
  const costTerm =
    (ctx.budgetUse ?? "ausschoepfen") === "sparen"
      ? breakdown.costCents
      : breakdown.underTargetCents * w.underTargetFactor +
        breakdown.costCents * w.costWithinTargetFactor -
        evaluation.savedCents * w.offerSavingsFactor;

  const score =
    costTerm +
    breakdown.overBudgetCents * w.overBudgetFactor -
    offers * w.offerBonusCents -
    shared * w.sharedIngredientBonusCents -
    breakdown.stockUsed * w.stockUseBonusCents -
    breakdown.liked * w.likedBonusCents +
    breakdown.wasteCents * w.wasteFactor +
    breakdown.extraStores * config.extraStorePenaltyCents +
    adjacentSameKind * w.adjacentKindPenaltyCents +
    repeatedKind * w.repeatedKindPenaltyCents +
    sameProtein * w.sameProteinPenaltyCents +
    sameProteinExtra * w.sameProteinExtraPenaltyCents +
    unmatched * w.unmatchedIngredientPenaltyCents +
    breakdown.missing * config.missingItemPenaltyCents +
    fromPrevious * w.previousPlanPenaltyCents +
    changed * w.changePenaltyCents;

  return { score, breakdown, evaluation };
}
