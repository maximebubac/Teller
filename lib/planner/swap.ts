import type { Recipe } from "@/lib/core/types";

/**
 * Vorläufige Tausch-, Neuplanungs- und Spar-Logik für Etappe 1.
 * TODO(Etappe 4): durch den Optimierer mit gewichteter Bewertungsfunktion ersetzen
 * (Budget, Angebote, geteilte Zutaten, Ladenzahl, Abwechslung). Die Signaturen bleiben.
 */

export type DietPreference = "alles" | "vegetarisch" | "vegan";

export function matchesDiet(recipe: Recipe, diet: DietPreference): boolean {
  if (diet === "alles") return true;
  return recipe.diet.includes(diet);
}

/** Kandidaten für einen Tag: passende Ernährung, nicht schon im Plan, andere Gerichtsart als die Nachbartage. */
export function swapCandidates(
  pool: readonly Recipe[],
  plan: readonly Recipe[],
  dayIndex: number,
  diet: DietPreference,
): Recipe[] {
  const inPlan = new Set(plan.map((r) => r.id));
  const neighbours = [plan[dayIndex - 1]?.kind, plan[dayIndex + 1]?.kind].filter(Boolean);
  const base = pool.filter((r) => !inPlan.has(r.id) && matchesDiet(r, diet));
  const varied = base.filter((r) => !neighbours.includes(r.kind));
  return varied.length > 0 ? varied : base;
}

/**
 * Nächster Tauschvorschlag: Kandidaten nach Preis sortiert, `cursor` blättert weiter,
 * damit wiederholtes Tippen nicht zwischen zwei Rezepten pendelt.
 */
export function pickSwap(
  candidates: readonly Recipe[],
  costOf: (recipe: Recipe) => number,
  cursor: number,
): Recipe | null {
  if (candidates.length === 0) return null;
  const sorted = [...candidates].sort((a, b) => costOf(a) - costOf(b) || a.id.localeCompare(b.id));
  return sorted[cursor % sorted.length];
}

/** Deterministischer Zufall (mulberry32), damit „Neu planen“ testbar bleibt. */
function seededRandom(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Zufällige Woche ohne doppelte Rezepte und ohne gleiche Gerichtsart an Folgetagen. */
export function shufflePlan(pool: readonly Recipe[], diet: DietPreference, days: number, seed: number): Recipe[] {
  const random = seededRandom(seed);
  const remaining = pool.filter((r) => matchesDiet(r, diet));
  const plan: Recipe[] = [];
  while (plan.length < days && remaining.length > 0) {
    const prevKind = plan.at(-1)?.kind;
    const options = remaining.filter((r) => r.kind !== prevKind);
    const from = options.length > 0 ? options : remaining;
    const pick = from[Math.floor(random() * from.length)];
    plan.push(pick);
    remaining.splice(remaining.indexOf(pick), 1);
  }
  return plan;
}

/** Ersetzt Rezepte, die nicht zur Ernährung passen, durch den günstigsten passenden Kandidaten. */
export function enforceDiet(
  plan: readonly Recipe[],
  pool: readonly Recipe[],
  diet: DietPreference,
  costOf: (recipe: Recipe) => number,
): Recipe[] {
  const result = [...plan];
  result.forEach((recipe, day) => {
    if (matchesDiet(recipe, diet)) return;
    const replacement = pickSwap(swapCandidates(pool, result, day, diet), costOf, 0);
    if (replacement) result[day] = replacement;
  });
  return result;
}

/**
 * Greedy: tauscht so lange den Tag mit der größten Ersparnis, bis das Budget reicht
 * oder kein Tausch mehr hilft. `totalOf` bepreist einen kompletten Plan (inkl. Packungen).
 */
export function cheapenPlan(
  plan: readonly Recipe[],
  pool: readonly Recipe[],
  diet: DietPreference,
  budgetCents: number,
  totalOf: (plan: readonly Recipe[]) => number,
  maxSteps = 7,
): Recipe[] {
  let current = [...plan];
  let currentTotal = totalOf(current);
  for (let step = 0; step < maxSteps && currentTotal > budgetCents; step++) {
    let best: { plan: Recipe[]; total: number } | null = null;
    for (let day = 0; day < current.length; day++) {
      for (const candidate of swapCandidates(pool, current, day, diet)) {
        const next = [...current];
        next[day] = candidate;
        const total = totalOf(next);
        if (total < currentTotal && (!best || total < best.total)) best = { plan: next, total };
      }
    }
    if (!best) break;
    current = best.plan;
    currentTotal = best.total;
  }
  return current;
}
