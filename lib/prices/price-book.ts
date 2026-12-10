import type { CatalogProduct, PriceSource, Product, StorePrice } from "@/lib/core/types";
import type { StoreId } from "@/lib/core/stores";
import { baseQuantity, isUsable, type MatchedOffer } from "@/lib/offers/types";
import { SEED_DATE, SEED_LABEL, SEED_PRICES } from "./seed-prices";

/**
 * Preisbasis: Normalpreise je Laden und Produkt, jeweils mit Quelle und Datum.
 * Rangfolge: eigene Korrektur > Preis vom eigenen Kassenbon > jüngster Altpreis aus einem Angebot > Startwert.
 */

export interface PriceRow {
  productId: string;
  store: StoreId;
  source: PriceSource;
  cents: number;
  label: string;
  /** YYYY-MM-DD */
  observedAt: string;
  estimated: boolean;
}

export function seedPriceRows(): PriceRow[] {
  return SEED_PRICES.map(([productId, store, cents, estimated]) => ({
    productId,
    store,
    source: "startwert" as const,
    cents,
    label: estimated ? `${SEED_LABEL} (geschätzt)` : SEED_LABEL,
    observedAt: SEED_DATE,
    estimated: Boolean(estimated),
  }));
}

const RANK: Record<PriceSource, number> = { korrektur: 4, kassenbon: 3, angebot: 2, startwert: 1 };

/** Gültiger Normalpreis je Produkt und Laden */
export function resolvePrices(rows: readonly PriceRow[]): Map<string, Map<StoreId, PriceRow>> {
  const result = new Map<string, Map<StoreId, PriceRow>>();
  for (const row of rows) {
    const byStore = result.get(row.productId) ?? new Map<StoreId, PriceRow>();
    const current = byStore.get(row.store);
    const better =
      !current ||
      RANK[row.source] > RANK[current.source] ||
      (RANK[row.source] === RANK[current.source] && row.observedAt > current.observedAt);
    if (better) byStore.set(row.store, row);
    result.set(row.productId, byStore);
  }
  return result;
}

/** Altpreis eines Angebots auf die Katalogpackung umgerechnet – null, wenn Einheiten nicht passen */
export function regularFromOffer(offer: MatchedOffer, product: CatalogProduct): number | null {
  if (!offer.oldPriceCents) return null;
  const qty = baseQuantity(offer);
  if (qty.unit !== product.pack.unit) return null;
  return Math.round((offer.oldPriceCents / qty.amount) * product.pack.amount);
}

function offerLabel(offer: MatchedOffer): string {
  const { amount, unit } = baseQuantity(offer);
  if (unit === "stk") return amount === 1 ? "1 Stück" : `${amount} Stück`;
  if (amount >= 1000 && amount % 100 === 0) return `${String(amount / 1000).replace(".", ",")} ${unit === "g" ? "kg" : "l"}`;
  return `${amount} ${unit}`;
}

/**
 * Katalog + Preisbasis + gültige Angebote → Produkte mit Preisen je Laden.
 * Je Laden zählt das günstigste nutzbare Angebot (gemessen am Grundpreis).
 */
export function buildProducts(
  catalog: readonly CatalogProduct[],
  prices: Map<string, Map<StoreId, PriceRow>>,
  offers: readonly MatchedOffer[],
): Product[] {
  const bestOffer = new Map<string, MatchedOffer>();
  for (const offer of offers) {
    if (!isUsable(offer)) continue;
    const key = `${offer.productId}|${offer.store}`;
    const current = bestOffer.get(key);
    const unit = (o: MatchedOffer) => o.priceCents / baseQuantity(o).amount;
    if (!current || unit(offer) < unit(current)) bestOffer.set(key, offer);
  }

  return catalog.map((product) => {
    const storePrices: Partial<Record<StoreId, StorePrice>> = {};
    for (const [store, row] of prices.get(product.id) ?? []) {
      storePrices[store] = {
        regularCents: row.cents,
        estimated: row.estimated,
        source: row.source,
        sourceLabel: row.label,
        observedAt: row.observedAt,
      };
    }
    for (const [key, offer] of bestOffer) {
      const [productId, store] = key.split("|") as [string, StoreId];
      if (productId !== product.id) continue;
      const qty = baseQuantity(offer);
      if (qty.unit !== product.pack.unit) continue;
      const samePack = Math.abs(qty.amount - product.pack.amount) < 1e-6;
      const existing = storePrices[store];
      // Laden ohne bekannten Normalpreis: Altpreis (oder Angebotspreis) als Normalpreis übernehmen
      const regular = existing?.regularCents ?? regularFromOffer(offer, product) ?? Math.round((offer.priceCents / qty.amount) * product.pack.amount);
      storePrices[store] = {
        ...existing,
        regularCents: regular,
        estimated: existing?.estimated ?? !offer.oldPriceCents,
        offerCents: offer.priceCents,
        offerId: offer.id,
        ...(samePack ? {} : { offerPack: { amount: qty.amount, label: offerLabel(offer) } }),
      };
    }
    return { ...product, prices: storePrices };
  });
}
