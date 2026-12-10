import { toIsoDate } from "@/lib/core/dates";
import { STORE_LABEL, type StoreId } from "@/lib/core/stores";
import type { ReceiptOutput } from "@/lib/ai/receipt-extraction";
import type { Db } from "@/lib/db/client";
import { listPriceRows, recordReceiptPrice } from "@/lib/db/prices-repo";
import { matchOffer } from "@/lib/offers/matching";
import { baseQuantity } from "@/lib/offers/types";
import { CATALOG_BY_ID } from "./catalog";
import { resolvePrices } from "./price-book";

/**
 * Kassenbon → echte Normalpreise des Ladens.
 *
 * Übernommen wird nur, was sicher ist: Zeilen ohne Rabatt, sicher einem Katalogprodukt zugeordnet,
 * mit passender Einheit und ohne krassen Sprung zum bisherigen Preis (Faktor 2,5 – meist eine falsch
 * gelesene Packungsgröße). Alles andere wird im Ergebnis genannt, aber nicht gespeichert.
 */

export interface ReceiptPriceUpdate {
  productId: string;
  name: string;
  previousCents: number | null;
  cents: number;
  /** Packungsgröße stand nicht auf dem Bon – Katalogpackung angenommen */
  packAssumed: boolean;
}

export interface ReceiptResult {
  store: StoreId;
  date: string;
  lines: number;
  updated: ReceiptPriceUpdate[];
  /** Rabattierte Zeilen – kein Normalpreis */
  discounted: number;
  /** Keinem Produkt aus den Rezepten zugeordnet */
  unmatched: string[];
  /** Preis wirkte unplausibel und wurde nicht übernommen */
  implausible: string[];
}

export class ReceiptError extends Error {}

const CHAINS: [RegExp, StoreId][] = [
  [/\brewe\b/i, "rewe"],
  [/\blidl\b/i, "lidl"],
  [/\baldi\b/i, "aldi"],
  [/\b(edeka|marktkauf)\b/i, "edeka"],
  [/\bpenny\b/i, "penny"],
  [/\bkaufland\b/i, "kaufland"],
];

export function storeFromReceiptName(name: string | null): StoreId | null {
  if (!name) return null;
  return CHAINS.find(([re]) => re.test(name))?.[1] ?? null;
}

/** Bon-Datum, wenn plausibel (nicht in der Zukunft, höchstens ein gutes Jahr alt) – sonst heute. */
export function receiptDate(value: string | null, now: Date): string {
  const today = toIsoDate(now);
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value > today) return today;
  const oldest = toIsoDate(new Date(now.getTime() - 400 * 86_400_000));
  return value < oldest ? today : value;
}

const PLAUSIBLE_FACTOR = 2.5;

export async function learnFromReceipt(
  db: Db,
  store: StoreId,
  output: ReceiptOutput,
  { now = new Date() }: { now?: Date } = {},
): Promise<ReceiptResult> {
  if (!output.isReceipt || output.items.length === 0) throw new ReceiptError("Auf dem Bild wurde kein Kassenbon erkannt.");
  const printed = storeFromReceiptName(output.storeName);
  if (printed && printed !== store) {
    throw new ReceiptError(`Der Bon ist von ${STORE_LABEL[printed]}, nicht von ${STORE_LABEL[store]}. Bitte oben den richtigen Laden wählen.`);
  }
  const date = receiptDate(output.date, now);
  const current = resolvePrices(await listPriceRows(db));

  const byProduct = new Map<string, ReceiptPriceUpdate>();
  const unmatched: string[] = [];
  const implausible: string[] = [];
  let discounted = 0;

  for (const item of output.items) {
    if (item.discounted) {
      discounted++;
      continue;
    }
    if (!(item.unitPriceCents > 0) || !(item.quantity > 0)) continue;
    const match = matchOffer(
      { name: item.name, brand: item.brand ?? undefined, category: item.category, quantity: item.quantity, unit: item.unit },
      CATALOG_BY_ID,
    );
    const product = match.status === "auto" && match.productId ? CATALOG_BY_ID.get(match.productId) : undefined;
    if (!product) {
      unmatched.push(item.name);
      continue;
    }
    const qty = baseQuantity(item);
    let cents: number;
    let packAssumed = false;
    if (item.quantityKnown && qty.unit === product.pack.unit) {
      cents = Math.round((item.unitPriceCents / qty.amount) * product.pack.amount);
    } else if (!item.quantityKnown) {
      // Größe unbekannt: Bonpreis gilt für die übliche Packung des Katalogs
      cents = item.unitPriceCents;
      packAssumed = true;
    } else {
      unmatched.push(item.name);
      continue;
    }
    const previous = current.get(product.id)?.get(store)?.cents ?? null;
    if (previous && (cents > previous * PLAUSIBLE_FACTOR || cents * PLAUSIBLE_FACTOR < previous)) {
      implausible.push(item.name);
      continue;
    }
    byProduct.set(product.id, { productId: product.id, name: product.name, previousCents: previous, cents, packAssumed });
  }

  for (const update of byProduct.values()) {
    await recordReceiptPrice(db, {
      productId: update.productId,
      store,
      cents: update.cents,
      label: `Dein Kassenbon${update.packAssumed ? " (übliche Packung angenommen)" : ""}`,
      observedAt: date,
    });
  }

  return { store, date, lines: output.items.length, updated: [...byProduct.values()], discounted, unmatched, implausible };
}
