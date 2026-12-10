import { z } from "zod";
import { addDays, toIsoDate } from "@/lib/core/dates";
import type { StoreId } from "@/lib/core/stores";
import type { Offer, OfferProvider } from "./types";

/**
 * Open Prices (Open Food Facts): offene, gemeinschaftlich gesammelte Preisdatenbank
 * (Lizenz ODbL, offizielle öffentliche API). Wir nutzen nur von Nutzern gemeldete
 * **Aktionspreise** (`price_is_discounted`) der letzten Tage aus der Region der PLZ.
 *
 * Ehrliche Grenzen:
 * - Das sind beobachtete Preise, keine Prospekte: In Deutschland ist die Abdeckung noch dünn,
 *   und die Gültigkeitsdauer ist unbekannt (wir nehmen 3 Tage ab Meldung an).
 * - Feldnamen stammen aus der veröffentlichten API-Dokumentation. Live ließ sich die API in der
 *   Entwicklungsumgebung nicht abrufen (Netzwerk gesperrt) – darum prüft Zod jede Zeile, und
 *   unbekannte Formen werden verworfen statt die App zu stören.
 *   TODO(Betrieb): Nach dem ersten echten Abruf Feldnamen gegen die Antwort prüfen.
 * - Pflicht laut Lizenz: Quelle nennen („Open Prices / Open Food Facts, ODbL“) – geschieht in der App.
 */

export const OPEN_PRICES_API = "https://prices.openfoodfacts.org/api/v1/prices";
const LOOKBACK_DAYS = 4;
const ASSUMED_VALID_DAYS = 3;
const MAX_PAGES = 3;

const OpenPriceSchema = z.object({
  id: z.number(),
  price: z.number().positive(),
  price_is_discounted: z.boolean().optional().catch(undefined),
  price_without_discount: z.number().positive().nullable().optional().catch(null),
  price_per: z.string().nullable().optional().catch(null),
  currency: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}/),
  category_tag: z.string().nullable().optional().catch(null),
  product: z
    .object({
      product_name: z.string().nullable().optional(),
      brands: z.string().nullable().optional(),
      product_quantity: z.number().nullable().optional(),
      product_quantity_unit: z.string().nullable().optional(),
      image_url: z.string().nullable().optional(),
    })
    .nullable()
    .optional()
    .catch(null),
  location: z
    .object({
      osm_name: z.string().nullable().optional(),
      osm_brand: z.string().nullable().optional(),
      osm_address_postcode: z.string().nullable().optional(),
      osm_address_country: z.string().nullable().optional(),
    })
    .nullable()
    .optional()
    .catch(null),
});
type OpenPrice = z.infer<typeof OpenPriceSchema>;

const PageSchema = z.object({ items: z.array(z.unknown()), pages: z.number().optional() });

const STORE_PATTERNS: [RegExp, StoreId][] = [
  [/\brewe\b/i, "rewe"],
  [/\blidl\b/i, "lidl"],
  [/\baldi\b/i, "aldi"],
  [/\bedeka\b|\bmarktkauf\b|\be center\b/i, "edeka"],
  [/\bpenny\b/i, "penny"],
  [/\bkaufland\b/i, "kaufland"],
];

export function storeFromLocation(location: OpenPrice["location"]): StoreId | null {
  const text = `${location?.osm_brand ?? ""} ${location?.osm_name ?? ""}`;
  return STORE_PATTERNS.find(([re]) => re.test(text))?.[1] ?? null;
}

/** „en:cherry-tomatoes“ → „cherry tomatoes“ (nur Notbehelf, wenn kein Produktname vorliegt) */
function categoryName(tag: string | null | undefined): string | null {
  if (!tag) return null;
  return tag.replace(/^[a-z]{2}:/, "").replace(/-/g, " ").trim() || null;
}

function quantityOf(row: OpenPrice): { quantity: number; unit: Offer["unit"] } | null {
  if (row.price_per === "KILOGRAM") return { quantity: 1, unit: "kg" };
  if (row.price_per === "UNIT") return { quantity: 1, unit: "stk" };
  const q = row.product?.product_quantity;
  const u = row.product?.product_quantity_unit?.toLowerCase();
  if (!q || q <= 0) return null;
  if (u === "g" || u === "kg" || u === "ml" || u === "l") return { quantity: q, unit: u };
  if (!u) return { quantity: q, unit: "g" }; // Open Food Facts speichert Mengen standardmäßig in g
  return null;
}

/** Eine Open-Prices-Zeile → Rohangebot (danach prüft OfferSchema). null = nicht verwendbar. */
export function toOffer(raw: unknown, plz: string, stores: ReadonlySet<StoreId>, since: string): Record<string, unknown> | null {
  const parsed = OpenPriceSchema.safeParse(raw);
  if (!parsed.success) return null;
  const row = parsed.data;
  if (row.currency !== "EUR" || row.price_is_discounted !== true) return null;
  const date = row.date.slice(0, 10);
  if (date < since) return null;
  const store = storeFromLocation(row.location);
  if (!store || !stores.has(store)) return null;
  // Region: gleiche Postleitregion (erste zwei Ziffern); ohne PLZ am Markt verwerfen wir die Meldung.
  const postcode = row.location?.osm_address_postcode?.trim();
  if (!postcode || postcode.slice(0, 2) !== plz.slice(0, 2)) return null;
  const qty = quantityOf(row);
  const name = row.product?.product_name?.trim() || categoryName(row.category_tag);
  if (!qty || !name) return null;

  const priceCents = Math.round(row.price * 100);
  const old = row.price_without_discount ? Math.round(row.price_without_discount * 100) : undefined;
  const validTo = toIsoDate(addDays(new Date(`${date}T12:00:00`), ASSUMED_VALID_DAYS));
  const image = row.product?.image_url;
  return {
    id: `openprices-${row.id}`,
    store,
    name,
    brand: row.product?.brands?.split(",")[0]?.trim() || undefined,
    priceCents,
    oldPriceCents: old && old > priceCents ? old : undefined,
    quantity: qty.quantity,
    unit: qty.unit,
    validFrom: date,
    validTo,
    category: "sonstiges",
    imageUrl: image && /^https:\/\//.test(image) ? image : undefined,
    source: "Open Prices (Open Food Facts, ODbL)",
    sourceUrl: `https://prices.openfoodfacts.org/prices/${row.id}`,
  };
}

export class OpenPricesProvider implements OfferProvider {
  readonly id = "openprices";
  readonly label = "Open Prices (Community-Preise)";

  constructor(
    private readonly options: { fetchImpl?: typeof fetch; now?: () => Date; timeoutMs?: number } = {},
  ) {}

  async fetchOffers(plz: string, stores: readonly StoreId[]): Promise<unknown[]> {
    const fetchImpl = this.options.fetchImpl ?? fetch;
    const now = this.options.now?.() ?? new Date();
    const since = toIsoDate(addDays(now, -LOOKBACK_DAYS));
    const wanted = new Set(stores);
    const out: Record<string, unknown>[] = [];

    for (let page = 1; page <= MAX_PAGES; page++) {
      const url = new URL(OPEN_PRICES_API);
      url.searchParams.set("price_is_discounted", "true");
      url.searchParams.set("currency", "EUR");
      url.searchParams.set("date__gte", since);
      url.searchParams.set("order_by", "-date");
      url.searchParams.set("size", "100");
      url.searchParams.set("page", String(page));
      let res: Response;
      try {
        res = await fetchImpl(url, {
          headers: { accept: "application/json", "user-agent": "Teller/0.6 (privater Essensplaner)" },
          signal: AbortSignal.timeout(this.options.timeoutMs ?? 10_000),
        });
      } catch {
        throw new Error("Open Prices ist gerade nicht erreichbar.");
      }
      if (!res.ok) throw new Error(`Open Prices antwortet mit ${res.status}`);
      const body = PageSchema.safeParse(await res.json());
      if (!body.success) throw new Error("Open Prices: unerwartetes Antwortformat");
      for (const item of body.data.items) {
        const offer = toOffer(item, plz, wanted, since);
        if (offer) out.push(offer);
      }
      if (body.data.items.length < 100 || (body.data.pages !== undefined && page >= body.data.pages)) break;
    }
    return out;
  }
}
