"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check } from "lucide-react";
import { AISLES, AISLE_LABEL } from "@/lib/core/types";
import { STORE_LABEL } from "@/lib/core/stores";
import { formatEuro } from "@/lib/core/format";
import { RECIPE_BY_ID } from "@/lib/mock/recipes";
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
  const { state, dispatch, evaluation } = useTeller();
  const { mode } = state.settings;
  const { items, stores, missing } = evaluation;
  const done = items.filter((i) => state.checked[i.productId]).length;

  // „Alle“: nach Laden in Routen-Reihenfolge. Ein Laden: nach Gängen im Markt.
  const groups: Group[] =
    mode === "alle"
      ? stores.map((s) => ({ key: s, title: STORE_LABEL[s], items: items.filter((i) => i.store === s) }))
      : AISLES.map((a) => ({ key: a.id, title: AISLE_LABEL[a.id], items: items.filter((i) => i.aisle === a.id) })).filter(
          (g) => g.items.length > 0,
        );

  return (
    <main className="px-5 pb-tabbar">
      <PageHeader label={`${done} von ${items.length} erledigt`} title="Einkaufsliste" />

      <Card className="flex items-center justify-between gap-4 p-5">
        <div className="min-w-0">
          <p className="text-[14px] whitespace-nowrap text-ink-2">
            {mode === "alle"
              ? `Optimale Route · ${stores.length} ${stores.length === 1 ? "Laden" : "Läden"}`
              : "Ein Laden · nach Gängen sortiert"}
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
                item={item}
                checked={Boolean(state.checked[item.productId])}
                onToggle={() => dispatch({ type: "toggleChecked", productId: item.productId })}
              />
            ))}
          </ListCard>
        </section>
      ))}

      {missing.length > 0 && (
        <section className="mt-7">
          <h2 className="label-caps mb-2.5 px-1 font-semibold text-ink-2">Nicht erhältlich</h2>
          <ListCard>
            {missing.map((m) => (
              <li key={m.productId} className="px-5 py-3.5">
                <p className="text-[16px]">{m.name}</p>
                <p className="text-[13px] text-ink-3">
                  Für {m.recipeIds.map((id) => RECIPE_BY_ID.get(id)?.shortTitle ?? id).join(", ")} · in diesem Modus
                  nicht im Sortiment
                </p>
              </li>
            ))}
          </ListCard>
        </section>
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

function ChecklistRow({ item, checked, onToggle }: { item: ListItem; checked: boolean; onToggle: () => void }) {
  return (
    <li>
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        onClick={onToggle}
        className="flex min-h-[60px] w-full items-center gap-4 px-5 text-left"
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
          className={`flex min-w-0 flex-1 items-center gap-3 transition-opacity duration-200 ${checked ? "opacity-40" : ""}`}
        >
          <span className="min-w-0 flex-1 truncate text-[17px]">{item.name}</span>
          <span className="shrink-0 text-[14px] text-ink-2">{item.quantityLabel}</span>
          <span className="w-[66px] shrink-0 text-right text-[16px] font-semibold tabular-nums">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={`${item.store}-${item.totalCents}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                {item.estimated ? "≈ " : ""}
                {formatEuro(item.totalCents)}
              </motion.span>
            </AnimatePresence>
          </span>
        </span>
      </button>
    </li>
  );
}
