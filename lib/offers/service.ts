import { toIsoDate } from "@/lib/core/dates";
import { STORE_IDS, STORE_LABEL } from "@/lib/core/stores";
import type { Db } from "@/lib/db/client";
import {
  deleteExpiredOffers,
  listFetchLog,
  listValidOffers,
  loadOverrides,
  replaceOffers,
  writeFetchLog,
  type FetchLog,
} from "@/lib/db/offers-repo";
import { recordObservedPrice } from "@/lib/db/prices-repo";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";
import { regularFromOffer } from "@/lib/prices/price-book";
import { matchOffers } from "./matching";
import { isUsable, OfferSchema, type MatchedOffer, type Offer, type OfferProvider } from "./types";

export interface RefreshOptions {
  now?: Date;
  /** Abruf erzwingen, auch wenn heute schon abgerufen wurde (Cron, Tests) */
  force?: boolean;
}

export interface SourceStatus {
  provider: string;
  label: string;
  ok: boolean;
  count: number;
  rejected: number;
  fetchedOn: string | null;
  message: string | null;
}

/** Prüft jedes Rohangebot mit Zod; ungültige werden verworfen und gezählt. */
export function validateOffers(raw: readonly unknown[]): { valid: Offer[]; rejected: number } {
  const valid: Offer[] = [];
  let rejected = 0;
  for (const item of raw) {
    const parsed = OfferSchema.safeParse(item);
    if (parsed.success) valid.push(parsed.data);
    else rejected++;
  }
  return { valid, rejected };
}

/**
 * Hält die Angebote einer PLZ aktuell: höchstens ein Abruf pro Tag und Quelle.
 * Fällt eine Quelle aus, bleiben ihre bisherigen Angebote erhalten und die anderen laufen weiter.
 */
export async function refreshOffers(
  db: Db,
  plz: string,
  providers: readonly OfferProvider[],
  { now = new Date(), force = false }: RefreshOptions = {},
): Promise<SourceStatus[]> {
  const today = toIsoDate(now);
  await deleteExpiredOffers(db, today);
  const log = new Map((await listFetchLog(db, plz)).map((l) => [l.provider, l]));
  const overrides = await loadOverrides(db);

  const statuses: SourceStatus[] = [];
  for (const provider of providers) {
    const previous = log.get(provider.id);
    if (!force && previous?.fetchedOn === today) {
      statuses.push({ ...previous, label: provider.label });
      continue;
    }
    let entry: FetchLog;
    try {
      const raw = await provider.fetchOffers(plz, STORE_IDS);
      const { valid, rejected } = validateOffers(raw);
      const current = valid.filter((o) => o.validTo >= today);
      const matched = matchOffers(current, provider.id, CATALOG_BY_ID, overrides);
      await replaceOffers(db, plz, provider.id, matched);
      await recordRegularPrices(db, matched);
      entry = { provider: provider.id, fetchedOn: today, ok: true, count: matched.length, rejected, message: null };
    } catch (error) {
      entry = {
        provider: provider.id,
        fetchedOn: today,
        ok: false,
        count: previous?.count ?? 0,
        rejected: 0,
        message: error instanceof Error ? error.message.slice(0, 300) : "Unbekannter Fehler",
      };
    }
    await writeFetchLog(db, plz, entry);
    statuses.push({ ...entry, label: provider.label });
  }
  return statuses;
}

/** Jedes gesehene Angebot aktualisiert den Normalpreis (Altpreis) in der Preisbasis. */
export async function recordRegularPrices(db: Db, offers: readonly MatchedOffer[]): Promise<void> {
  for (const offer of offers) {
    if (!isUsable(offer)) continue;
    const product = CATALOG_BY_ID.get(offer.productId!);
    if (!product) continue;
    const cents = regularFromOffer(offer, product);
    if (cents === null) continue;
    await recordObservedPrice(db, {
      productId: product.id,
      store: offer.store,
      cents,
      label: `Altpreis aus ${STORE_LABEL[offer.store]}-Prospekt`,
      observedAt: offer.validFrom,
    });
  }
}

/**
 * Gültige Angebote einer PLZ. Hat der Nutzer für einen Laden echte Angebote übernommen,
 * entfallen dort die Testdaten – sonst stünden erfundene neben echten Preisen.
 */
export async function currentOffers(db: Db, plz: string, now = new Date()): Promise<MatchedOffer[]> {
  return preferImported(await listValidOffers(db, plz, toIsoDate(now)));
}

export function preferImported(list: readonly MatchedOffer[]): MatchedOffer[] {
  const imported = new Set(list.filter((o) => o.provider.startsWith("import-")).map((o) => o.store));
  return list.filter((o) => !(o.provider === "mock" && imported.has(o.store)));
}

/** Zustand der selbst übernommenen Prospekte (eine Zeile je Laden). */
export async function importStatuses(db: Db, plz: string): Promise<SourceStatus[]> {
  const logs = await listFetchLog(db, plz);
  return logs
    .filter((l) => l.provider.startsWith("import-"))
    .flatMap((l) => {
      const store = l.provider.slice("import-".length);
      if (!(STORE_IDS as readonly string[]).includes(store)) return [];
      return [{ ...l, label: `${STORE_LABEL[store as (typeof STORE_IDS)[number]]}-Prospekt (selbst übernommen)` }];
    });
}
