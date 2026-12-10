import { and, eq, gte, lt, lte } from "drizzle-orm";
import type { StoreId } from "@/lib/core/stores";
import type { MatchOverrides } from "@/lib/offers/matching";
import type { MatchedOffer, OfferCategory } from "@/lib/offers/types";
import type { Db } from "./client";
import { matchOverrides, offerFetches, offers } from "./schema";

type OfferRow = typeof offers.$inferSelect;

function fromRow(r: OfferRow): MatchedOffer {
  return {
    id: r.id,
    provider: r.provider,
    store: r.store as StoreId,
    name: r.name,
    ...(r.brand ? { brand: r.brand } : {}),
    priceCents: r.priceCents,
    ...(r.oldPriceCents ? { oldPriceCents: r.oldPriceCents } : {}),
    quantity: r.quantity,
    unit: r.unit as MatchedOffer["unit"],
    ...(r.unitPriceCents ? { unitPriceCents: r.unitPriceCents } : {}),
    validFrom: r.validFrom,
    validTo: r.validTo,
    category: r.category as OfferCategory,
    ...(r.imageUrl ? { imageUrl: r.imageUrl } : {}),
    source: r.source,
    ...(r.sourceUrl ? { sourceUrl: r.sourceUrl } : {}),
    productId: r.productId,
    confidence: r.confidence,
    matchStatus: r.matchStatus,
  };
}

/** Gültige Angebote einer PLZ an einem Tag */
export async function listValidOffers(db: Db, plz: string, today: string): Promise<MatchedOffer[]> {
  const rows = await db
    .select()
    .from(offers)
    .where(and(eq(offers.plz, plz), lte(offers.validFrom, today), gte(offers.validTo, today)));
  return rows.map(fromRow);
}

/** Ersetzt alle Angebote einer Quelle für eine PLZ (in einem Schritt) */
export async function replaceOffers(db: Db, plz: string, provider: string, list: readonly MatchedOffer[]): Promise<void> {
  const del = db.delete(offers).where(and(eq(offers.plz, plz), eq(offers.provider, provider)));
  const values = list.map((o) => ({
    id: o.id,
    plz,
    provider,
    store: o.store,
    name: o.name,
    brand: o.brand ?? null,
    priceCents: o.priceCents,
    oldPriceCents: o.oldPriceCents ?? null,
    quantity: o.quantity,
    unit: o.unit,
    unitPriceCents: o.unitPriceCents ?? null,
    validFrom: o.validFrom,
    validTo: o.validTo,
    category: o.category,
    imageUrl: o.imageUrl ?? null,
    source: o.source,
    sourceUrl: o.sourceUrl ?? null,
    productId: o.productId,
    confidence: o.confidence,
    matchStatus: o.matchStatus,
  }));
  if (values.length === 0) {
    await del;
    return;
  }
  // Doppelte IDs einer Quelle zusammenfassen (letzter gewinnt)
  const unique = [...new Map(values.map((v) => [v.id, v])).values()];
  const chunks = [];
  for (let i = 0; i < unique.length; i += 100) chunks.push(db.insert(offers).values(unique.slice(i, i + 100)));
  await db.batch([del, ...chunks] as [typeof del, ...typeof chunks]);
}

export async function deleteExpiredOffers(db: Db, today: string): Promise<number> {
  const result = await db.delete(offers).where(lt(offers.validTo, today));
  return result.rowsAffected;
}

export interface FetchLog {
  provider: string;
  fetchedOn: string;
  ok: boolean;
  count: number;
  rejected: number;
  message: string | null;
}

export async function listFetchLog(db: Db, plz: string): Promise<FetchLog[]> {
  return db
    .select({
      provider: offerFetches.provider,
      fetchedOn: offerFetches.fetchedOn,
      ok: offerFetches.ok,
      count: offerFetches.count,
      rejected: offerFetches.rejected,
      message: offerFetches.message,
    })
    .from(offerFetches)
    .where(eq(offerFetches.plz, plz));
}

export async function writeFetchLog(db: Db, plz: string, log: FetchLog): Promise<void> {
  await db
    .insert(offerFetches)
    .values({ plz, ...log })
    .onConflictDoUpdate({ target: [offerFetches.plz, offerFetches.provider], set: { ...log } });
}

export async function loadOverrides(db: Db): Promise<MatchOverrides> {
  const rows = await db.select().from(matchOverrides);
  return new Map(rows.map((r) => [r.key, r.productId]));
}

export async function saveOverride(db: Db, key: string, productId: string | null): Promise<void> {
  await db
    .insert(matchOverrides)
    .values({ key, productId, decidedAt: new Date() })
    .onConflictDoUpdate({ target: matchOverrides.key, set: { productId, decidedAt: new Date() } });
}

/** Wendet eine Entscheidung sofort auf gespeicherte Angebote an */
export async function applyOverrideToOffers(db: Db, ids: readonly { id: string; plz: string }[], productId: string | null): Promise<void> {
  for (const { id, plz } of ids) {
    await db
      .update(offers)
      .set({ productId, confidence: productId ? 1 : 0, matchStatus: productId ? "bestaetigt" : "abgelehnt" })
      .where(and(eq(offers.id, id), eq(offers.plz, plz)));
  }
}

export async function listOffersByIds(db: Db, plz: string, ids: readonly string[]): Promise<MatchedOffer[]> {
  const all = await db.select().from(offers).where(eq(offers.plz, plz));
  return all.filter((r) => ids.includes(r.id)).map(fromRow);
}

/** Alle PLZ, für die schon einmal Angebote geladen wurden (für den täglichen Abruf per Cron). */
export async function listKnownPlz(db: Db): Promise<string[]> {
  const rows = await db.selectDistinct({ plz: offerFetches.plz }).from(offerFetches);
  return rows.map((r) => r.plz).sort();
}
