"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Star } from "lucide-react";
import { DAY_SHORT, formatWeekdayDate } from "@/lib/core/dates";
import { discountPercent, formatEuro } from "@/lib/core/format";
import { STORE_LABEL, type StoreId } from "@/lib/core/stores";
import { offerWeek } from "@/lib/offers/mock-provider";
import type { OfferRelation } from "@/lib/offers/plan-relation";
import type { PlanEvaluation } from "@/lib/planner/evaluate";
import { useTeller } from "../teller-provider";
import { Card } from "../ui/card";
import { ChipGroup } from "../ui/chip-group";
import { PageHeader } from "../ui/page-header";

type Filter = "alle" | StoreId;

/** Wird das Angebot im aktuellen Einkaufsmodus tatsächlich eingekauft? */
function isUsed(relation: OfferRelation, evaluation: PlanEvaluation): boolean {
  return evaluation.items.some(
    (i) => i.productId === relation.offer.productId && i.store === relation.offer.store && i.isOffer,
  );
}

export function OffersScreen() {
  const { state, now, offers, evaluation, days } = useTeller();
  const [filter, setFilter] = useState<Filter>("alle");

  const relevant = offers.filter((r) => r.days.length > 0);
  const recipesWithOffer = days.filter((d) => d.pricing.hasOffer).length;
  const visible = offers
    .filter((r) => filter === "alle" || r.offer.store === filter)
    .sort(
      (a, b) =>
        Number(isUsed(b, evaluation)) - Number(isUsed(a, evaluation)) ||
        Number(b.days.length > 0) - Number(a.days.length > 0) ||
        discountPercent(b.offer.regularCents, b.offer.priceCents) -
          discountPercent(a.offer.regularCents, a.offer.priceCents),
    );

  const filterOptions = [
    { value: "alle" as Filter, label: "Alle" },
    ...state.settings.favoriteStores.map((s) => ({ value: s as Filter, label: STORE_LABEL[s] })),
  ];

  return (
    <main className="px-5 pb-tabbar">
      <PageHeader
        label={`Gültig bis ${formatWeekdayDate(offerWeek(now).to)} · PLZ ${state.settings.plz}`}
        title="Angebote"
      />
      <ChipGroup label="Laden filtern" layoutId="offer-filter" options={filterOptions} value={filter} onChange={setFilter} />

      <Card className="mt-5 flex items-center gap-4 p-5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-tile bg-accent-soft text-accent">
          <Star size={20} strokeWidth={1.8} aria-hidden="true" />
        </span>
        <div>
          <p className="text-[17px] font-semibold leading-snug">
            {relevant.length} {relevant.length === 1 ? "Angebot passt" : "Angebote passen"} zu deinem Plan
          </p>
          <p className="text-[15px] text-ink-2">
            Automatisch in {recipesWithOffer} {recipesWithOffer === 1 ? "Rezept" : "Rezepte"} eingebaut
          </p>
        </div>
      </Card>

      <ul className="mt-4 flex flex-col gap-3">
        <AnimatePresence initial={false} mode="popLayout">
          {visible.map((relation) => (
            <motion.li
              key={relation.offer.id}
              layout
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              <OfferRow relation={relation} used={isUsed(relation, evaluation)} />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {visible.length === 0 && (
        <p className="mt-8 text-center text-[15px] text-ink-2">Für diesen Laden liegen diese Woche keine Angebote vor.</p>
      )}
    </main>
  );
}

function relationText(relation: OfferRelation): string | null {
  const { days } = relation;
  if (days.length === 0) return null;
  if (days.length === 1) return `${days[0].recipe.shortTitle} (${DAY_SHORT[days[0].dayIndex]})`;
  return `${days.length} Rezepten`;
}

function OfferRow({ relation, used }: { relation: OfferRelation; used: boolean }) {
  const { offer, days } = relation;
  const text = relationText(relation);
  return (
    <Card className="flex items-center gap-4 p-4 pr-5">
      <span className="flex h-12 w-[58px] shrink-0 items-center justify-center rounded-tile bg-line text-[15px] font-semibold tabular-nums">
        −{discountPercent(offer.regularCents, offer.priceCents)}%
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[17px] font-semibold">{offer.name}</p>
        <p className="text-[14px] text-ink-2">
          {STORE_LABEL[offer.store]} · {offer.packLabel}
        </p>
        {text && (
          <p className={`text-[14px] font-semibold ${used ? "text-save" : "text-ink-3"}`}>
            {used ? (days.length === 1 ? `Für ${text}` : `In ${text}`) : `Passt zu ${text} · nicht in deiner Route`}
          </p>
        )}
      </div>
      <div className="shrink-0 text-right">
        <p className="text-[18px] font-bold tabular-nums">{formatEuro(offer.priceCents)}</p>
        <p className="text-[14px] text-ink-3 tabular-nums line-through">
          <span className="sr-only">statt </span>
          {formatEuro(offer.regularCents)}
        </p>
      </div>
    </Card>
  );
}
