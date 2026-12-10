import type { AisleId, Product } from "@/lib/core/types";
import type { PlanEvaluation } from "@/lib/planner/evaluate";

/**
 * Vorrat zu Hause (Menge je Produkt in g, ml oder Stück).
 *
 * Wochenwechsel: Was der Plan aus dem Vorrat genommen hat, ist verbraucht. Reste gekaufter
 * Packungen kommen dazu – aber nur bei haltbarer Ware (Nudeln, Dosen, Gewürze, Tiefkühl).
 * Frisches wird nicht übernommen, weil es bis zur nächsten Woche meist nicht mehr gut ist.
 * Als gekauft gilt, was auf der Einkaufsliste abgehakt wurde.
 */

export type StockMap = Record<string, number>;

export const DURABLE_AISLES: ReadonlySet<AisleId> = new Set<AisleId>(["trockenware", "konserven", "saucen-gewuerze", "tiefkuehl"]);
export const MAX_STOCK_ENTRIES = 200;
const MAX_QTY = 100_000;

const tidy = (qty: number) => Math.round(qty * 10) / 10;

export function cleanStock(stock: StockMap): StockMap {
  const entries = Object.entries(stock)
    .filter(([id, qty]) => id.length <= 100 && Number.isFinite(qty) && qty > 0.05)
    .map(([id, qty]) => [id, Math.min(MAX_QTY, tidy(qty))] as const)
    .slice(0, MAX_STOCK_ENTRIES);
  return Object.fromEntries(entries);
}

export function rollStock(
  stock: StockMap,
  lastWeek: Pick<PlanEvaluation, "items" | "fromStock">,
  checked: Readonly<Record<string, true>>,
  products: ReadonlyMap<string, Pick<Product, "aisle">>,
): StockMap {
  const next: StockMap = { ...stock };
  for (const use of lastWeek.fromStock) next[use.productId] = (next[use.productId] ?? 0) - use.usedQty;
  for (const item of lastWeek.items) {
    if (!checked[item.productId]) continue;
    const aisle = products.get(item.productId)?.aisle;
    if (!aisle || !DURABLE_AISLES.has(aisle)) continue;
    const leftover = item.packs * item.packAmount - item.neededQty;
    if (leftover > 0) next[item.productId] = (next[item.productId] ?? 0) + leftover;
  }
  return cleanStock(next);
}

const qtyFormat = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });

/** „350 g“, „1,2 kg“, „3 Stück“ */
export function stockLabel(qty: number, unit: "g" | "ml" | "stk"): string {
  if (unit === "stk") return `${qtyFormat.format(qty)} Stück`;
  if (qty >= 1000) return `${qtyFormat.format(qty / 1000)} ${unit === "g" ? "kg" : "l"}`;
  return `${Math.round(qty)} ${unit}`;
}
