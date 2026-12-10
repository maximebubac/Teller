import { addDays, startOfWeek, toIsoDate } from "@/lib/core/dates";
import { STORE_LABEL, type StoreId } from "@/lib/core/stores";
import type { FlyerOutput } from "@/lib/ai/flyer-extraction";
import type { Db } from "@/lib/db/client";
import { loadOverrides, replaceOffers, writeFetchLog } from "@/lib/db/offers-repo";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";
import { slugify } from "@/lib/recipes/build-title";
import { matchOffers } from "./matching";
import { recordRegularPrices, validateOffers } from "./service";
import { isUsable } from "./types";

/**
 * Vom Nutzer übernommene Prospekte („Angebote übernehmen“).
 * Jede Kette hat eine eigene Quelle `import-<laden>`: eine neue Übernahme ersetzt nur die
 * Angebote dieses Ladens. Abgelaufene Angebote räumt der normale Ablauf (deleteExpiredOffers) weg.
 */

export const IMPORT_PREFIX = "import-";

export function importProviderId(store: StoreId): string {
  return `${IMPORT_PREFIX}${store}`;
}

export function importStoreOf(provider: string): StoreId | null {
  if (!provider.startsWith(IMPORT_PREFIX)) return null;
  const store = provider.slice(IMPORT_PREFIX.length);
  return store in STORE_LABEL ? (store as StoreId) : null;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Gültigkeit des Prospekts. Fehlt sie, gilt die laufende Woche bis Samstag
 * (so laufen die Wochenangebote der großen Ketten); am Sonntag die kommende Woche.
 */
export function flyerValidity(output: Pick<FlyerOutput, "validFrom" | "validTo">, now: Date): { from: string; to: string } {
  const today = toIsoDate(now);
  const sunday = now.getDay() === 0;
  const monday = startOfWeek(sunday ? addDays(now, 1) : now);
  const fallback = { from: toIsoDate(monday), to: toIsoDate(addDays(monday, 5)) };
  const from = output.validFrom && ISO.test(output.validFrom) ? output.validFrom : null;
  const to = output.validTo && ISO.test(output.validTo) ? output.validTo : null;
  if (!from && !to) return fallback;
  const start = from ?? (to! < today ? to! : today);
  // Ohne Ende: höchstens eine Woche ab Beginn
  const end = to ?? toIsoDate(addDays(new Date(`${start}T12:00:00`), 6));
  return start <= end ? { from: start, to: end } : fallback;
}

export interface ImportResult {
  store: StoreId;
  validFrom: string;
  validTo: string;
  /** Übernommene Angebote */
  count: number;
  /** Davon für Rezept-Produkte nutzbar */
  usable: number;
  /** Zur Bestätigung vorgeschlagen */
  suggestions: number;
  /** Nur mit App/Coupon gültig – nicht übernommen */
  loyaltySkipped: number;
  /** Unvollständig oder unplausibel */
  rejected: number;
}

export class ImportError extends Error {}

/** Wandelt die KI-Antwort in Teller-Angebote um, prüft sie mit dem Angebots-Schema und speichert sie. */
export async function saveImportedOffers(
  db: Db,
  plz: string,
  store: StoreId,
  output: FlyerOutput,
  { now = new Date(), sourceUrl }: { now?: Date; sourceUrl?: string } = {},
): Promise<ImportResult> {
  if (!output.isFlyer || output.offers.length === 0) {
    throw new ImportError("Im übergebenen Inhalt wurden keine Angebote gefunden.");
  }
  const today = toIsoDate(now);
  const { from, to } = flyerValidity(output, now);
  if (to < today) throw new ImportError(`Dieser Prospekt ist abgelaufen (gültig bis ${to.split("-").reverse().join(".")}).`);

  const label = STORE_LABEL[store];
  const loyaltySkipped = output.offers.filter((o) => o.loyaltyOnly).length;
  const raw = output.offers
    .filter((o) => !o.loyaltyOnly)
    .map((o) => ({
      id: `${importProviderId(store)}-${slugify(`${o.brand ?? ""} ${o.name}`).slice(0, 80)}-${o.quantity}${o.unit}`,
      store,
      name: o.name,
      ...(o.brand?.trim() ? { brand: o.brand.trim() } : {}),
      priceCents: o.priceCents,
      // Unplausible Altpreise weglassen statt das ganze Angebot zu verwerfen
      ...(o.oldPriceCents && o.oldPriceCents > o.priceCents ? { oldPriceCents: o.oldPriceCents } : {}),
      quantity: o.quantity,
      unit: o.unit,
      validFrom: from,
      validTo: to,
      category: o.category,
      source: `${label}-Prospekt (selbst übernommen)`,
      ...(sourceUrl ? { sourceUrl } : {}),
    }));
  const { valid, rejected } = validateOffers(raw);
  if (valid.length === 0) throw new ImportError("Die gefundenen Angebote waren unvollständig. Bitte mehr vom Prospekt übergeben.");

  const provider = importProviderId(store);
  const matched = matchOffers(valid, provider, CATALOG_BY_ID, await loadOverrides(db));
  await replaceOffers(db, plz, provider, matched);
  await recordRegularPrices(db, matched);
  await writeFetchLog(db, plz, { provider, fetchedOn: today, ok: true, count: matched.length, rejected, message: null });

  return {
    store,
    validFrom: from,
    validTo: to,
    count: matched.length,
    usable: matched.filter(isUsable).length,
    suggestions: matched.filter((m) => m.matchStatus === "vorschlag").length,
    loyaltySkipped,
    rejected,
  };
}
