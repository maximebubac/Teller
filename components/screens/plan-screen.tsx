"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDownRight, SlidersHorizontal, X } from "lucide-react";
import { DAY_SHORT, weekLabel } from "@/lib/core/dates";
import { formatEuro, formatEuroCompact } from "@/lib/core/format";
import type { Recipe } from "@/lib/core/types";
import { cheapenPlan, optimizePlan } from "@/lib/planner/optimizer";
import { scorePlan } from "@/lib/planner/score";
import { ImportReminder } from "../import-reminder";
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
  const { state, dispatch, now, days, evaluation, recipes, preferences, planContext, fullPlan } = useTeller();
  const { settings } = state;
  const deficit = evaluation.totalCents - settings.budgetCents;
  // Gilt nur für die Einstellungen, unter denen gespart wurde
  const settingsKey = `${settings.mode}|${settings.budgetCents}|${settings.persons}|${settings.lunchPortions}|${settings.meals}|${state.plan.join(",")}`;
  const [overFor, setOverFor] = useState<string | null>(null);
  const stillOver = overFor === settingsKey;

  /** Setzt die geplanten Tage und füllt die übrigen (über der Mahlzeitenzahl) mit bisherigen Rezepten auf. */
  const commit = (active: readonly Recipe[], reseed = false) => {
    dispatch({ type: "setPlan", plan: planIds(active).split(","), reseed });
  };

  const replan = () => {
    const previous = [...days.map((d) => d.recipe.id), ...state.history.flat()];
    const result = optimizePlan(recipes, { ...planContext, previous }, {
      days: settings.meals,
      seed: state.planSeed + 1,
      preferences,
    });
    if (result.plan.length === settings.meals) commit(result.plan, true);
    setOverFor(null);
  };

  const planIds = (active: readonly Recipe[]) => {
    const ids = active.map((r) => r.id);
    const rest = fullPlan.map((r) => r.id).filter((id) => !ids.includes(id));
    return [...ids, ...rest, ...fullPlan.map((r) => r.id)].slice(0, 7).join(",");
  };

  const cheapen = () => {
    const result = cheapenPlan(days.map((d) => d.recipe), recipes, planContext, preferences);
    commit(result.plan);
    // Die Suche endet im besten erreichbaren Plan – reicht es dann nicht, hilft erneutes Tippen nicht.
    if (scorePlan(result.plan, planContext).breakdown.overBudgetCents > 0) {
      setOverFor(`${settings.mode}|${settings.budgetCents}|${settings.persons}|${settings.lunchPortions}|${settings.meals}|${planIds(result.plan)}`);
    }
  };

  return (
    <main className="px-5 pb-tabbar">
      <PageHeader
        label={weekLabel(now)}
        title="Diese Woche"
        action={<IconButton icon={SlidersHorizontal} href="/onboarding" label="Einstellungen" />}
      />

      <ImportReminder className="mb-4" />

      <AnimatePresence initial={false}>
        {!state.welcomeDone && (
          <motion.section {...fade} aria-labelledby="willkommen" className="mb-4">
            <Card className="relative p-5">
              <button
                type="button"
                onClick={() => dispatch({ type: "finishWelcome" })}
                aria-label="Begrüßung schließen"
                className="absolute top-2 right-2 flex size-11 items-center justify-center rounded-full text-ink-3 transition-colors hover:text-ink"
              >
                <X size={18} strokeWidth={1.8} aria-hidden="true" />
              </button>
              <h2 id="willkommen" className="pr-8 text-[20px] font-semibold tracking-[-0.01em]">
                Willkommen bei Teller
              </h2>
              <p className="mt-1.5 text-[15px] leading-snug text-ink-2">
                Teller plant deine Abendessen für die Woche – passend zu Budget und Wochenangeboten. Stell kurz ein, für wie
                viele Personen du kochst, wie viel du ausgeben willst und wo du einkaufst.
              </p>
              <div className="mt-4 flex gap-2.5">
                <Link
                  href="/onboarding"
                  onClick={() => dispatch({ type: "finishWelcome" })}
                  className="inline-flex h-11 items-center rounded-full bg-ink px-5 text-[16px] font-semibold text-canvas transition hover:bg-white"
                >
                  Einrichten
                </Link>
                <button
                  type="button"
                  onClick={() => dispatch({ type: "finishWelcome" })}
                  className="inline-flex h-11 items-center rounded-full bg-line px-5 text-[16px] font-semibold transition hover:bg-raised"
                >
                  Später
                </button>
              </div>
            </Card>
          </motion.section>
        )}
      </AnimatePresence>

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
            {settings.persons} {settings.persons === 1 ? "Person" : "Personen"} · {settings.meals} Abendessen
            {settings.lunchPortions > 0 ? ` + ${settings.lunchPortions} Mittagessen-${settings.lunchPortions === 1 ? "Portion" : "Portionen"}` : ""} ·{" "}
            {modeDescription(settings.mode)}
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
                <span className="font-semibold text-accent tabular-nums">{formatEuro(deficit)}</span>
                {stillOver ? "." : " – günstigere Rezepte vorschlagen?"}
              </p>
              {stillOver ? (
                <p className="text-[14px] text-ink-2">
                  Günstiger geht es mit deinen Rezepten nicht. Budget erhöhen, weniger Abendessen planen
                  {settings.mode === "alle" ? "" : " oder einen anderen Laden wählen"}.
                </p>
              ) : (
                <PillButton variant="quiet" className="self-start bg-line hover:bg-raised" onClick={cheapen}>
                  Günstigere Rezepte vorschlagen
                </PillButton>
              )}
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
