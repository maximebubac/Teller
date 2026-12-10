import { and, eq, sql } from "drizzle-orm";
import type { StoreId } from "@/lib/core/stores";
import { seedPriceRows, type PriceRow } from "@/lib/prices/price-book";
import type { Db } from "./client";
import { prices } from "./schema";

export async function listPriceRows(db: Db): Promise<PriceRow[]> {
  const rows = await db.select().from(prices);
  return rows.map((r) => ({ ...r, store: r.store as StoreId }));
}

/** Startwerte aus dem Code übernehmen (neue Produkte, geänderte Richtwerte). Korrekturen bleiben unberührt. */
export async function syncSeedPrices(db: Db): Promise<void> {
  const rows = seedPriceRows();
  for (let i = 0; i < rows.length; i += 100) {
    await db
      .insert(prices)
      .values(rows.slice(i, i + 100))
      .onConflictDoUpdate({
        target: [prices.productId, prices.store, prices.source],
        set: { cents: sql`excluded.cents`, label: sql`excluded.label`, observedAt: sql`excluded.observed_at`, estimated: sql`excluded.estimated` },
      });
  }
}

/** Altpreis aus einem Prospekt – überschreibt nur ältere Beobachtungen */
export async function recordObservedPrice(db: Db, row: Omit<PriceRow, "source" | "estimated">): Promise<void> {
  await db
    .insert(prices)
    .values({ ...row, source: "angebot", estimated: false })
    .onConflictDoUpdate({
      target: [prices.productId, prices.store, prices.source],
      set: { cents: row.cents, label: row.label, observedAt: row.observedAt },
      setWhere: sql`${prices.observedAt} <= ${row.observedAt}`,
    });
}

/** Normalpreis von einem Kassenbon – überschreibt nur ältere Bons */
export async function recordReceiptPrice(db: Db, row: Omit<PriceRow, "source" | "estimated">): Promise<void> {
  await db
    .insert(prices)
    .values({ ...row, source: "kassenbon", estimated: false })
    .onConflictDoUpdate({
      target: [prices.productId, prices.store, prices.source],
      set: { cents: row.cents, label: row.label, observedAt: row.observedAt },
      setWhere: sql`${prices.observedAt} <= ${row.observedAt}`,
    });
}

export async function setPriceCorrection(db: Db, productId: string, store: StoreId, cents: number, today: string): Promise<void> {
  await db
    .insert(prices)
    .values({ productId, store, source: "korrektur", cents, label: "Eigene Korrektur", observedAt: today, estimated: false })
    .onConflictDoUpdate({ target: [prices.productId, prices.store, prices.source], set: { cents, observedAt: today } });
}

export async function removePriceCorrection(db: Db, productId: string, store: StoreId): Promise<void> {
  await db.delete(prices).where(and(eq(prices.productId, productId), eq(prices.store, store), eq(prices.source, "korrektur")));
}
