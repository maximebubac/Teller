"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { ArrowRight, Check, ChevronRight, House, Receipt, X } from "lucide-react";
import { stockLabel } from "@/lib/app/stock";
import { AISLES, AISLE_LABEL } from "@/lib/core/types";
import { STORE_LABEL } from "@/lib/core/stores";
import { formatEuro } from "@/lib/core/format";
import type { ListItem } from "@/lib/planner/evaluate";
import { useTeller } from "../teller-provider";
import { AnimatedEuro } from "../ui/animated-euro";
import { Card, ListCard } from "../ui/card";
import { PageHeader } from "../ui/page-header";

interface Group {
  key: string;
  title: string;
  items: ListItem[];
}

export function ListScreen() {
  const { state, dispatch, evaluation, recipeById } = useTeller();
  const { mode } = state.settings;
  const { items, stores, missing, extras } = evaluation;
  const done =
    items.filter((i) => state.checked[i.productId]).length + extras.filter((e) => state.checked[`extra:${e.key}`]).length;
  const total = items.length + extras.length;

  // „Alle“: nach Laden in Routen-Reihenfolge. Ein Laden: nach Gängen im Markt.
  const groups: Group[] =
    mode === "alle"
      ? stores.map((s) => ({ key: s, title: STORE_LABEL[s], items: items.filter((i) => i.store === s) }))
      : AISLES.map((a) => ({ key: a.id, title: AISLE_LABEL[a.id], items: items.filter((i) => i.aisle === a.id) })).filter(
          (g) => g.items.length > 0,
        );

  return (
    <main className="px-5 pb-tabbar">
      <PageHeader label={`${done} von ${total} erledigt`} title="Einkaufsliste" />

      <Card className="flex items-center justify-between gap-4 p-5">
        <div className="min-w-0">
          <p className="text-[14px] text-ink-2">
            {mode === "alle"
              ? `Optimale Route · ${stores.length} ${stores.length === 1 ? "Laden" : "Läden"}`
              : "Nach Gängen sortiert"}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[18px] font-semibold">
            {mode === "alle"
              ? stores.map((s, i) => (
                  <span key={s} className="inline-flex items-center gap-1.5">
                    {i > 0 && <ArrowRight size={16} strokeWidth={2} aria-label="dann" />}
                    {STORE_LABEL[s]}
                  </span>
                ))
              : `Nur ${STORE_LABEL[mode]}`}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <AnimatedEuro
            cents={evaluation.totalCents}
            approx={evaluation.estimated}
            className="block text-[28px] font-bold tracking-[-0.02em]"
          />
          {evaluation.savedCents > 0 && (
            <p className="text-[14px] font-semibold text-save">
              −<AnimatedEuro cents={evaluation.savedCents} /> gespart
            </p>
          )}
        </div>
      </Card>

      {groups.map((group) => (
        <section key={group.key} className="mt-7">
          <div className="mb-2.5 flex items-baseline justify-between px-1">
            <h2 className="label-caps font-semibold text-ink-2">{group.title}</h2>
            <span className="text-[15px] text-ink-2 tabular-nums">
              {formatEuro(group.items.reduce((s, i) => s + i.totalCents, 0))}
            </span>
          </div>
          <ListCard>
            {group.items.map((item) => (
              <ChecklistRow
                key={item.productId}
                item={{
                  name: item.name,
                  quantityLabel: item.quantityLabel,
                  priceText: `${item.estimated ? "≈ " : ""}${formatEuro(item.totalCents)}`,
                  animationKey: `${item.store}-${item.totalCents}`,
                }}
                checked={Boolean(state.checked[item.productId])}
                onToggle={() => dispatch({ type: "toggleChecked", productId: item.productId })}
                onHave={() =>
                  dispatch({ type: "setStock", productId: item.productId, qty: (state.stock[item.productId] ?? 0) + item.neededQty })
                }
              />
            ))}
          </ListCard>
        </section>
      ))}

      <StockSection />

      {missing.length > 0 && (
        <section className="mt-7">
          <h2 className="label-caps mb-2.5 px-1 font-semibold text-ink-2">Nicht erhältlich</h2>
          <ListCard>
            {missing.map((m) => (
              <li key={m.productId} className="px-5 py-3.5">
                <p className="text-[16px]">{m.name}</p>
                <p className="text-[13px] text-ink-3">
                  Für {m.recipeIds.map((id) => recipeById.get(id)?.shortTitle ?? id).join(", ")} · in diesem Modus
                  nicht im Sortiment
                </p>
              </li>
            ))}
          </ListCard>
        </section>
      )}

      {extras.length > 0 && (
        <section className="mt-7">
          <div className="mb-2.5 flex items-baseline justify-between px-1">
            <h2 className="label-caps font-semibold text-ink-2">Ohne Preis</h2>
            <span className="text-[13px] text-ink-3">noch keinem Produkt zugeordnet</span>
          </div>
          <ListCard>
            {extras.map((extra) => (
              <ChecklistRow
                key={extra.key}
                item={{
                  name: extra.name,
                  quantityLabel: extra.amountText,
                  priceText: "–",
                  subtitle: `Für ${extra.recipeIds.map((id) => recipeById.get(id)?.shortTitle ?? id).join(", ")}`,
                }}
                checked={Boolean(state.checked[`extra:${extra.key}`])}
                onToggle={() => dispatch({ type: "toggleChecked", productId: `extra:${extra.key}` })}
              />
            ))}
          </ListCard>
        </section>
      )}

      {done > 0 && (
        <Link
          href="/preise/kassenbon"
          className="mt-7 flex min-h-[56px] items-center gap-3 rounded-card bg-card px-4 transition hover:bg-line"
        >
          <Receipt size={18} strokeWidth={1.8} className="shrink-0 text-accent" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-semibold">Einkauf erledigt? Kassenbon fotografieren</span>
            <span className="block text-[13px] text-ink-3">Teller lernt die echten Preise deines Ladens</span>
          </span>
          <ChevronRight size={18} strokeWidth={1.8} className="shrink-0 text-ink-3" aria-hidden="true" />
        </Link>
      )}

      {done > 0 && (
        <button
          type="button"
          onClick={() => dispatch({ type: "clearChecked" })}
          className="mx-auto mt-6 block min-h-11 px-4 text-[15px] text-ink-2 hover:text-ink"
        >
          Alle Haken entfernen
        </button>
      )}
    </main>
  );
}

interface RowContent {
  name: string;
  quantityLabel: string;
  priceText: string;
  subtitle?: string;
  /** Wechselt der Wert, blendet der Preis weich über */
  animationKey?: string;
}

/** Vorrat zu Hause: was der Plan davon nimmt, Reste der Vorwochen, zurück auf die Liste. */
function StockSection() {
  const { state, dispatch, evaluation, productById, recipeById } = useTeller();
  const entries = Object.entries(state.stock).flatMap(([productId, qty]) => {
    const product = productById.get(productId);
    return product ? [{ productId, qty, product, use: evaluation.fromStock.find((u) => u.productId === productId) }] : [];
  });
  if (entries.length === 0) return null;
  entries.sort((a, b) => Number(Boolean(b.use)) - Number(Boolean(a.use)) || a.product.name.localeCompare(b.product.name, "de"));

  return (
    <section className="mt-7" aria-labelledby="vorrat-titel">
      <div className="mb-2.5 flex items-baseline justify-between px-1">
        <h2 id="vorrat-titel" className="label-caps font-semibold text-ink-2">
          Vorrat zu Hause
        </h2>
        <span className="text-[13px] text-ink-3">wird nicht gekauft</span>
      </div>
      <ListCard>
        {entries.map(({ productId, qty, product, use }) => (
          <li key={productId} className="flex min-h-[60px] items-center gap-3 pl-5 pr-2">
            <House size={18} strokeWidth={1.8} className="shrink-0 text-save" aria-hidden="true" />
            <span className="min-w-0 flex-1 py-2">
              <span className="block truncate text-[17px]">{product.name}</span>
              <span className="block truncate text-[13px] text-ink-3">
                {use
                  ? `${stockLabel(use.usedQty, use.unit)} für ${use.recipeIds.map((id) => recipeById.get(id)?.shortTitle ?? id).join(", ")}${use.complete ? "" : " · Rest wird gekauft"}`
                  : "diese Woche nicht gebraucht"}
              </span>
            </span>
            <span className="shrink-0 text-[14px] text-ink-2">{stockLabel(qty, product.pack.unit)}</span>
            <button
              type="button"
              onClick={() => dispatch({ type: "setStock", productId, qty: null })}
              aria-label={`${product.name} aus dem Vorrat entfernen`}
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-3 transition-colors hover:text-ink"
            >
              <X size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ListCard>
      <p className="mt-2 px-1 text-[13px] leading-snug text-ink-3">
        Mit dem Häuschen bei einem Artikel trägst du ein, was du schon da hast. Reste von Nudeln, Dosen, Gewürzen und
        Tiefkühlware übernimmt Teller zur neuen Woche automatisch, wenn du sie abgehakt (also gekauft) hast.
      </p>
    </section>
  );
}

function ChecklistRow({
  item,
  checked,
  onToggle,
  onHave,
}: {
  item: RowContent;
  checked: boolean;
  onToggle: () => void;
  /** „Hab ich da“ – kommt in den Vorrat statt auf die Liste */
  onHave?: () => void;
}) {
  return (
    <li className="flex items-center">
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        onClick={onToggle}
        className={`flex min-h-[60px] min-w-0 flex-1 items-center gap-4 text-left ${onHave ? "pl-5" : "px-5"}`}
      >
        <span
          className={`flex size-[26px] shrink-0 items-center justify-center rounded-full transition-colors duration-200 ${
            checked ? "bg-save text-canvas" : "border-2 border-raised text-raised"
          }`}
          aria-hidden="true"
        >
          <Check size={15} strokeWidth={checked ? 3 : 2.2} />
        </span>
        <span
          className={`flex min-w-0 flex-1 items-center gap-3 py-2 transition-opacity duration-200 ${checked ? "opacity-40" : ""}`}
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[17px]">{item.name}</span>
            {item.subtitle && <span className="block truncate text-[13px] text-ink-3">{item.subtitle}</span>}
          </span>
          <span className="shrink-0 text-[14px] text-ink-2">{item.quantityLabel}</span>
          <span className="w-[66px] shrink-0 text-right text-[16px] font-semibold tabular-nums">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={item.animationKey ?? item.priceText}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                {item.priceText}
              </motion.span>
            </AnimatePresence>
          </span>
        </span>
      </button>
      {onHave && (
        <button
          type="button"
          onClick={onHave}
          aria-label={`${item.name}: hab ich zu Hause`}
          title="Hab ich zu Hause"
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-3 transition-colors hover:text-ink"
        >
          <House size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
      )}
    </li>
  );
}
