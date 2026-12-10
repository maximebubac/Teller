"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { ChevronDown, ChevronRight, CircleAlert, Download, Star } from "lucide-react";
import { DAY_SHORT, formatWeekdayDate } from "@/lib/core/dates";
import { discountPercent, formatEuro } from "@/lib/core/format";
import { STORE_LABEL, type StoreId } from "@/lib/core/stores";
import { offerQuantityLabel, offerUnitPriceLabel } from "@/lib/offers/format";
import { offerWeek } from "@/lib/offers/mock-provider";
import type { OfferRelation } from "@/lib/offers/plan-relation";
import type { MatchedOffer } from "@/lib/offers/types";
import type { PlanEvaluation } from "@/lib/planner/evaluate";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";
import { ImportReminder } from "../import-reminder";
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

function discount(offer: MatchedOffer): number {
  return offer.oldPriceCents ? discountPercent(offer.oldPriceCents, offer.priceCents) : 0;
}

export function OffersScreen() {
  const { state, now, offers, evaluation, days, sources, offersPlz, importedWeeks } = useTeller();
  const [filter, setFilter] = useState<Filter>("alle");
  const [showOther, setShowOther] = useState(false);

  const byStore = <T extends { store: StoreId }>(o: T) => filter === "alle" || o.store === filter;
  const relevant = offers.usable.filter((r) => r.days.length > 0);
  const recipesWithOffer = days.filter((d) => d.pricing.hasOffer).length;
  const visible = offers.usable
    .filter((r) => byStore(r.offer))
    .sort(
      (a, b) =>
        Number(isUsed(b, evaluation)) - Number(isUsed(a, evaluation)) ||
        Number(b.days.length > 0) - Number(a.days.length > 0) ||
        discount(b.offer) - discount(a.offer),
    );
  const suggestions = offers.suggestions.filter((r) => byStore(r.offer));
  const other = offers.other.filter(byStore);
  const validTo = [...offers.usable.map((r) => r.offer.validTo)].sort().at(-1);
  const failed = sources.filter((s) => !s.ok);

  const filterOptions = [
    { value: "alle" as Filter, label: "Alle" },
    ...state.settings.favoriteStores.map((s) => ({ value: s as Filter, label: STORE_LABEL[s] })),
  ];

  return (
    <main className="px-5 pb-tabbar">
      <PageHeader
        label={`Gültig bis ${formatWeekdayDate(validTo ? new Date(`${validTo}T12:00:00`) : offerWeek(now).to)} · PLZ ${offersPlz}`}
        title="Angebote"
      />
      <ChipGroup label="Laden filtern" layoutId="offer-filter" options={filterOptions} value={filter} onChange={setFilter} />

      <ImportReminder className="mt-5" />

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

      {failed.length > 0 && (
        <p role="status" className="mt-3 flex gap-2 px-1 text-[13px] text-ink-2">
          <CircleAlert size={16} strokeWidth={1.8} className="mt-px shrink-0 text-accent" aria-hidden="true" />
          {failed.map((s) => s.label).join(", ")} gerade nicht erreichbar – es gelten die zuletzt geladenen Angebote.
        </p>
      )}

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

      {suggestions.length > 0 && (
        <section className="mt-8" aria-labelledby="suggestions-title">
          <h2 id="suggestions-title" className="text-section">
            Passt das?
          </h2>
          <p className="mt-1 mb-3 text-[14px] text-ink-2">
            Unsichere Treffer werden erst eingeplant, wenn du sie bestätigst.
          </p>
          <ul className="flex flex-col gap-3">
            {suggestions.map((relation) => (
              <li key={relation.offer.id}>
                <SuggestionRow relation={relation} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {other.length > 0 && (
        <section className="mt-8">
          <button
            type="button"
            onClick={() => setShowOther(!showOther)}
            aria-expanded={showOther}
            className="flex min-h-11 w-full items-center justify-between text-left"
          >
            <span className="text-section">Weitere Angebote</span>
            <span className="flex items-center gap-1 text-[15px] text-ink-2">
              {other.length}
              <ChevronDown size={16} strokeWidth={1.8} className={`transition-transform ${showOther ? "rotate-180" : ""}`} aria-hidden="true" />
            </span>
          </button>
          {showOther && (
            <Card className="mt-2 divide-y divide-line">
              {other.map((offer) => (
                <div key={offer.id} className="flex min-h-[56px] items-center gap-3 px-4 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[16px]">{offer.name}</p>
                    <p className="text-[13px] text-ink-3">
                      {STORE_LABEL[offer.store]} · {offerQuantityLabel(offer)} · {offer.matchStatus === "abgelehnt" ? "von dir abgelehnt" : "kein Rezept-Produkt"}
                    </p>
                  </div>
                  <span className="shrink-0 text-[15px] tabular-nums text-ink-2">{formatEuro(offer.priceCents)}</span>
                </div>
              ))}
            </Card>
          )}
        </section>
      )}

      <Link
        href={`/angebote/uebernehmen${filter !== "alle" ? `?laden=${filter}` : ""}`}
        className="mt-8 flex min-h-[56px] items-center gap-3 rounded-card bg-card px-4 transition hover:bg-line"
      >
        <Download size={18} strokeWidth={1.8} className="shrink-0 text-accent" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-semibold">Echte Angebote übernehmen</span>
          <span className="block text-[13px] text-ink-3">
            {importedWeeks.length > 0
              ? importedWeeks.map((w) => `${STORE_LABEL[w.store]} bis ${w.validTo.split("-").reverse().slice(0, 2).join(".")}.`).join(" · ")
              : "Prospekt deines Markts per Text, Screenshot oder PDF"}
          </span>
        </span>
        <ChevronRight size={18} strokeWidth={1.8} className="shrink-0 text-ink-3" aria-hidden="true" />
      </Link>

      <p className="mt-4 px-1 text-[12px] text-ink-3">
        Quelle: {sources.map((s) => `${s.label}${s.fetchedOn ? ` (abgerufen ${s.fetchedOn.split("-").reverse().join(".")})` : ""}`).join(", ") || "keine aktiv"}.
        Angebote werden höchstens einmal täglich je PLZ geladen.
      </p>
    </main>
  );
}

function relationText(relation: OfferRelation): string | null {
  const { days } = relation;
  if (days.length === 0) return null;
  if (days.length === 1) return `${days[0].recipe.shortTitle} (${DAY_SHORT[days[0].dayIndex]})`;
  return `${days.length} Rezepten`;
}

function PriceColumn({ offer }: { offer: MatchedOffer }) {
  return (
    <div className="shrink-0 text-right">
      <p className="text-[18px] font-bold tabular-nums">{formatEuro(offer.priceCents)}</p>
      {offer.oldPriceCents && (
        <p className="text-[14px] text-ink-3 tabular-nums line-through">
          <span className="sr-only">statt </span>
          {formatEuro(offer.oldPriceCents)}
        </p>
      )}
    </div>
  );
}

function OfferRow({ relation, used }: { relation: OfferRelation; used: boolean }) {
  const { offer, days } = relation;
  const text = relationText(relation);
  const pct = discount(offer);
  return (
    <Card className="flex items-center gap-4 p-4 pr-5">
      <span className="flex h-12 w-[58px] shrink-0 items-center justify-center rounded-tile bg-line text-[15px] font-semibold tabular-nums">
        {pct > 0 ? `−${pct}%` : "Neu"}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[17px] font-semibold">{offer.name}</p>
        <p className="truncate text-[14px] text-ink-2">
          {STORE_LABEL[offer.store]} · {offerQuantityLabel(offer)} <span className="text-ink-3">({offerUnitPriceLabel(offer)})</span>
        </p>
        {text && (
          <p className={`text-[14px] font-semibold ${used ? "text-save" : "text-ink-3"}`}>
            {used ? (days.length === 1 ? `Für ${text}` : `In ${text}`) : `Passt zu ${text} · nicht in deiner Route`}
          </p>
        )}
      </div>
      <PriceColumn offer={offer} />
    </Card>
  );
}

function SuggestionRow({ relation }: { relation: OfferRelation }) {
  const router = useRouter();
  const { offer } = relation;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const product = offer.productId ? CATALOG_BY_ID.get(offer.productId) : undefined;

  const decide = async (accept: boolean) => {
    setBusy(true);
    setError(false);
    try {
      const res = await fetch("/api/offers/match", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ offerId: offer.id, productId: accept ? offer.productId : null }),
      });
      if (!res.ok) throw new Error(String(res.status));
      router.refresh();
    } catch {
      setError(true);
      setBusy(false);
    }
  };

  return (
    <Card className="p-4 pr-5">
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-semibold">{offer.name}</p>
          <p className="text-[14px] text-ink-2">
            {STORE_LABEL[offer.store]} · {offerQuantityLabel(offer)}
          </p>
          <p className="text-[14px] text-ink-2">
            Als <span className="font-semibold text-ink">{product?.name ?? offer.productId}</span> verwenden?{" "}
            <span className="text-ink-3">({Math.round(offer.confidence * 100)} % sicher)</span>
          </p>
        </div>
        <PriceColumn offer={offer} />
      </div>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => decide(true)}
          className="h-11 flex-1 rounded-full bg-ink text-[15px] font-semibold text-canvas transition hover:bg-white disabled:opacity-60"
        >
          Ja, passt
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => decide(false)}
          className="h-11 flex-1 rounded-full bg-line text-[15px] font-semibold text-ink transition hover:bg-raised disabled:opacity-60"
        >
          Nein
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-[13px] text-accent">
          Speichern hat nicht geklappt.
        </p>
      )}
    </Card>
  );
}
