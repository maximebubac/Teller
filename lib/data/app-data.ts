import type { Product, Recipe } from "@/lib/core/types";
import type { Db } from "@/lib/db/client";
import { currentFeed, type FeedInfo } from "@/lib/feed/service";
import { listPriceRows } from "@/lib/db/prices-repo";
import { listRecipes } from "@/lib/db/recipes-repo";
import { createProviders } from "@/lib/offers/registry";
import { currentOffers, refreshOffers, type SourceStatus } from "@/lib/offers/service";
import type { MatchedOffer } from "@/lib/offers/types";
import { CATALOG } from "@/lib/prices/catalog";
import { buildProducts, resolvePrices } from "@/lib/prices/price-book";
import { hasAiKey, recipeSourceStatuses, type RecipeSourceStatus } from "@/lib/sources/registry";

export const PLZ_COOKIE = "teller_plz";
export const DEFAULT_PLZ = "10115";

export function sanitizePlz(value: string | undefined): string {
  return value && /^\d{5}$/.test(value) ? value : DEFAULT_PLZ;
}

export interface AppData {
  plz: string;
  recipes: Recipe[];
  products: Product[];
  offers: MatchedOffer[];
  sources: SourceStatus[];
  /** Rezeptquellen und ihr Zustand (für Einstellungen und Import-Hinweise) */
  recipeSources: RecipeSourceStatus[];
  /** Claude-Schlüssel hinterlegt – Beschreibungen können ausgelesen werden */
  aiAvailable: boolean;
  /** Feed „Gerade viral“: letzte KI-Websuche oder Beispiele */
  feed: FeedInfo;
}

/** Alles, was die Oberfläche braucht – Angebote höchstens einmal pro Tag und PLZ neu abgerufen. */
export async function loadAppData(db: Db, plz: string, now = new Date()): Promise<AppData> {
  const sources = await refreshOffers(db, plz, createProviders(), { now });
  const [recipes, rows, offers] = await Promise.all([listRecipes(db), listPriceRows(db), currentOffers(db, plz, now)]);
  const feed = await currentFeed(db, recipes, now);
  return {
    plz,
    recipes,
    products: buildProducts(CATALOG, resolvePrices(rows), offers),
    offers,
    sources,
    recipeSources: recipeSourceStatuses(),
    aiAvailable: hasAiKey(),
    feed,
  };
}
