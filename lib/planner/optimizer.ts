import type { Recipe } from "@/lib/core/types";
import { plannerConfig } from "./config";
import { scorePlan, type PlanContext } from "./score";
import { matchesPreferences, type Preferences } from "./preferences";

/**
 * Optimierer: randomisierter Greedy-Aufbau + lokale Verbesserung (Tausch einzelner Tage
 * gegen Rezepte außerhalb des Plans und Vertauschen zweier Tage).
 *
 * Ein ILP wäre exakt, lohnt sich hier aber nicht: Packungsrundung, geteilte Zutaten und
 * Ladenkombinationen machen das Modell nichtlinear, und bei ~20–200 Rezepten findet die
 * lokale Suche in wenigen Millisekunden sehr gute Pläne.
 */

export interface OptimizeOptions {
  days: number;
  seed: number;
  preferences: Preferences;
}

export interface OptimizeResult {
  plan: Recipe[];
  score: number;
}

/** Deterministischer Zufall (mulberry32) – „Neu planen“ bleibt testbar. */
export function seededRandom(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rezepte, die der Planer verwenden darf: vollständig und passend zu Ernährung/Ausschlüssen. */
export function plannablePool(pool: readonly Recipe[], prefs: Preferences): Recipe[] {
  const seen = new Set<string>();
  return pool.filter((r) => {
    if (seen.has(r.id) || r.status === "unvollstaendig" || r.ingredients.length === 0) return false;
    seen.add(r.id);
    return matchesPreferences(r, prefs);
  });
}

const scoreOf = (plan: readonly Recipe[], ctx: PlanContext) => scorePlan(plan, ctx).score;

function greedy(pool: readonly Recipe[], ctx: PlanContext, days: number, random: () => number, topK: number): Recipe[] {
  const plan: Recipe[] = [];
  const used = new Set<string>();
  while (plan.length < days) {
    const options = pool
      .filter((r) => !used.has(r.id))
      .map((r) => ({ r, s: scoreOf([...plan, r], ctx) }))
      .sort((a, b) => a.s - b.s || a.r.id.localeCompare(b.r.id));
    if (options.length === 0) break;
    const pick = options[Math.floor(random() * Math.min(topK, options.length))].r;
    plan.push(pick);
    used.add(pick.id);
  }
  return plan;
}

/** Verbessert einen Plan, bis kein einzelner Tausch mehr hilft (oder die Rundengrenze erreicht ist). */
export function improve(plan: readonly Recipe[], pool: readonly Recipe[], ctx: PlanContext, maxRounds: number): OptimizeResult {
  let current = [...plan];
  let best = scoreOf(current, ctx);
  for (let round = 0; round < maxRounds; round++) {
    let improved = false;
    for (let day = 0; day < current.length; day++) {
      const inPlan = new Set(current.map((r) => r.id));
      for (const candidate of pool) {
        if (inPlan.has(candidate.id)) continue;
        const next = [...current];
        next[day] = candidate;
        const s = scoreOf(next, ctx);
        if (s < best - 1e-9) {
          current = next;
          best = s;
          improved = true;
          inPlan.clear();
          current.forEach((r) => inPlan.add(r.id));
        }
      }
    }
    // Reihenfolge: zwei Tage vertauschen (nur Abwechslung betroffen)
    for (let a = 0; a < current.length; a++) {
      for (let b = a + 1; b < current.length; b++) {
        const next = [...current];
        [next[a], next[b]] = [next[b], next[a]];
        const s = scoreOf(next, ctx);
        if (s < best - 1e-9) {
          current = next;
          best = s;
          improved = true;
        }
      }
    }
    if (!improved) break;
  }
  return { plan: current, score: best };
}

/** Plant eine Woche von Grund auf („Neu planen“). */
export function optimizePlan(library: readonly Recipe[], ctx: PlanContext, { days, seed, preferences }: OptimizeOptions): OptimizeResult {
  const config = ctx.config ?? plannerConfig;
  const pool = plannablePool(library, preferences);
  const random = seededRandom(seed);
  let best: OptimizeResult | null = null;
  for (let i = 0; i < config.search.restarts; i++) {
    const start = greedy(pool, ctx, Math.min(days, pool.length), random, i === 0 ? 1 : config.search.greedyTopK);
    const result = improve(start, pool, ctx, config.search.maxImprovementRounds);
    if (!best || result.score < best.score) best = result;
  }
  return best ?? { plan: [], score: Infinity };
}

/**
 * Macht einen bestehenden Plan günstiger und tauscht dabei möglichst wenige Tage
 * (jede Änderung kostet `changePenaltyCents`).
 */
export function cheapenPlan(plan: readonly Recipe[], library: readonly Recipe[], ctx: PlanContext, preferences: Preferences): OptimizeResult {
  const config = ctx.config ?? plannerConfig;
  const pool = plannablePool(library, preferences);
  // „Günstiger“ heißt immer: Kosten senken – auch wenn sonst das Budget ausgeschöpft wird.
  return improve(plan, pool, { ...ctx, budgetUse: "sparen", keep: plan.map((r) => r.id) }, config.search.maxImprovementRounds);
}

/**
 * Tauschvorschläge für einen Tag, nach Bewertung des ganzen Plans sortiert.
 * `cursor` blättert weiter, damit wiederholtes Tippen nicht pendelt.
 */
export function rankSwapCandidates(plan: readonly Recipe[], day: number, library: readonly Recipe[], ctx: PlanContext, preferences: Preferences): Recipe[] {
  const inPlan = new Set(plan.map((r) => r.id));
  return plannablePool(library, preferences)
    .filter((r) => !inPlan.has(r.id))
    .map((r) => {
      const next = [...plan];
      next[day] = r;
      return { r, s: scoreOf(next, ctx) };
    })
    .sort((a, b) => a.s - b.s || a.r.id.localeCompare(b.r.id))
    .map((x) => x.r);
}

/** Ersetzt Tage, die nicht (mehr) zu Ernährung oder Ausschlüssen passen, durch den bestbewerteten Kandidaten. */
export function enforcePreferences(plan: readonly Recipe[], library: readonly Recipe[], ctx: PlanContext, preferences: Preferences): Recipe[] {
  const result = [...plan];
  result.forEach((recipe, day) => {
    if (matchesPreferences(recipe, preferences)) return;
    const [best] = rankSwapCandidates(result, day, library, ctx, preferences);
    if (best) result[day] = best;
  });
  return result;
}
