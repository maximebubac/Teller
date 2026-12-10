import type { Product } from "@/lib/core/types";
import { buildMockOffers } from "@/lib/offers/mock-provider";
import { matchOffers } from "@/lib/offers/matching";
import { OfferSchema } from "@/lib/offers/types";
import { CATALOG, CATALOG_BY_ID } from "@/lib/prices/catalog";
import { buildProducts, resolvePrices, seedPriceRows } from "@/lib/prices/price-book";

/**
 * Produkte mit Startpreisen und den Testangeboten – ohne Datenbank.
 * Für Tests und als Rückfall, falls die Datenbank nicht erreichbar ist.
 * Die App selbst lädt Preise und Angebote aus der Datenbank (lib/data/app-data.ts).
 */
const MOCK_DATE = new Date(2026, 11, 9);
const offers = buildMockOffers(MOCK_DATE).map((o) => OfferSchema.parse(o));

export const PRODUCTS: Product[] = buildProducts(
  CATALOG,
  resolvePrices(seedPriceRows()),
  matchOffers(offers, "mock", CATALOG_BY_ID),
);

export const PRODUCT_BY_ID: ReadonlyMap<string, Product> = new Map(PRODUCTS.map((p) => [p.id, p]));
