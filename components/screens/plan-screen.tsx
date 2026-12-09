"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDownRight, SlidersHorizontal } from "lucide-react";
import { DAY_SHORT, weekLabel } from "@/lib/core/dates";
import { formatEuro, formatEuroCompact } from "@/lib/core/format";
import { cheapenPlan, shufflePlan } from "@/lib/planner/swap";
import { ModeChips, modeDescription } from "../mode-chips";
import { useTeller } from "../teller-provider";
import { isApproximate } from "@/lib/planner/evaluate";
import { AnimatedEuro } from "../ui/animated-euro";
import { OfferTag } from "../ui/badges";
import { BudgetRing } from "../ui/budget-ring";
import { Card, ListCard } from "../ui/card";
import { IconButton } from "../ui/icon-button";
import { PageHeader, SectionHeader } from "../ui/page-header";
import { PillButton } from "../ui/pill-button";

const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.2 } };

export function PlanScreen() {
  const { state, dispatch, now, days, evaluation, totalOf, recipes, recipeById, preferences } = useTeller();
  const { settings } = state;
  const deficit = evaluation.totalCents - settings.budgetCents;

  const replan = () => {
    // TODO(Etappe 4): Optimierer statt Zufallsplan (Budget, Angebote, geteilte Zutaten).
    const shuffled = shufflePlan(recipes, preferences, 7, state.planSeed + 1).map((r) => r.id);
    if (shuffled.length === 7) dispatch({ type: "setPlan", plan: shuffled, reseed: true });
  };

  const cheapen = () => {
    const full = state.plan.map((id) => recipeById.get(id) ?? days[0].recipe);
    const active = full.slice(0, settings.meals);
    const cheaper = cheapenPlan(active, recipes, preferences, settings.budgetCents, totalOf);
    dispatch({ type: "setPlan", plan: [...cheaper, ...full.slice(settings.meals)].map((r) => r.id) });
  };

  return (
    <main className="px-5 pb-tabbar">
      <PageHeader
        label={weekLabel(now)}
        title="Diese Woche"
        action={<IconButton icon={SlidersHorizontal} href="/onboarding" label="Einstellungen" />}
      />

      <Card className="flex items-center gap-4 p-5">
        <BudgetRing ratio={evaluation.totalCents / settings.budgetCents} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] text-ink-2">Wochenbudget</p>
          <p className="mt-0.5 flex items-baseline gap-1.5 whitespace-nowrap">
            <AnimatedEuro
              cents={evaluation.totalCents}
              approx={evaluation.estimated}
              className="text-[28px] font-bold tracking-[-0.02em]"
            />
            <span className="text-[16px] text-ink-2">/ {formatEuroCompact(settings.budgetCents)}</span>
          </p>
          <AnimatePresence initial={false}>
            {evaluation.savedCents > 0 && (
              <motion.p
                {...fade}
                className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-save-soft px-3 py-2 text-[14px] leading-snug font-semibold text-save"
              >
                <ArrowDownRight size={16} strokeWidth={2} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  <AnimatedEuro cents={evaluation.savedCents} /> durch Angebote gespart
                </span>
              </motion.p>
            )}
          </AnimatePresence>
          <p className="mt-2.5 text-[13px] leading-snug text-ink-2">
            {settings.persons} {settings.persons === 1 ? "Person" : "Personen"} · {settings.meals} Abendessen · {modeDescription(settings.mode)}
          </p>
        </div>
      </Card>

      <section className="mt-7" aria-labelledby="einkaufen-bei">
        <h2 id="einkaufen-bei" className="mb-3 text-[15px] text-ink-2">
          Einkaufen bei
        </h2>
        <ModeChips layoutId="plan-mode" />
      </section>

      <AnimatePresence initial={false}>
        {deficit > 0 && (
          <motion.div {...fade} role="status" className="mt-4">
            <Card className="flex flex-col gap-3 p-4">
              <p className="text-[15px]">
                Mit {settings.mode === "alle" ? "der günstigsten Kombi" : modeDescription(settings.mode)} fehlen{" "}
                <span className="font-semibold text-accent tabular-nums">{formatEuro(deficit)}</span>.
              </p>
              <PillButton variant="quiet" className="self-start bg-line hover:bg-raised" onClick={cheapen}>
                Günstigere Rezepte vorschlagen
              </PillButton>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      <section className="mt-8">
        <SectionHeader title="Speiseplan" action={<PillButton onClick={replan}>Neu planen</PillButton>} />
        <ListCard>
          {days.map(({ dayIndex, recipe, pricing }) => (
            <li key={dayIndex}>
              <Link
                href={`/rezepte/${recipe.id}?tag=${dayIndex}`}
                className="flex min-h-[60px] items-center gap-4 px-5 transition-colors duration-200 hover:bg-line/50"
              >
                <span className="w-7 shrink-0 text-[15px] font-semibold text-ink-2">{DAY_SHORT[dayIndex]}</span>
                <span className="min-w-0 flex-1 truncate text-[17px]">{recipe.title}</span>
                <AnimatePresence initial={false}>
                  {pricing.hasOffer && (
                    <motion.span {...fade}>
                      <OfferTag />
                    </motion.span>
                  )}
                </AnimatePresence>
                <AnimatedEuro
                  cents={pricing.totalCents}
                  approx={isApproximate(pricing)}
                  className="shrink-0 text-right text-[16px] text-ink-2"
                />
              </Link>
            </li>
          ))}
        </ListCard>
        <p className="mt-3 px-1 text-[13px] text-ink-3">
          Preise je Gericht anteilig. Das Budget rechnet mit ganzen Packungen – Reste werden in anderen Rezepten
          weiterverwendet.
        </p>
      </section>
    </main>
  );
}
