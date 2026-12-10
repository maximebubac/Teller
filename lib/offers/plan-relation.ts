import type { Recipe } from "@/lib/core/types";
import type { StoreId } from "@/lib/core/stores";
import { isUsable, type MatchedOffer } from "./types";

export interface PlanDayRef {
  dayIndex: number;
  recipe: Recipe;
}

export interface OfferRelation {
  offer: MatchedOffer;
  /** Plantage, deren Rezepte das zugeordnete Produkt verwenden */
  days: PlanDayRef[];
}

export interface OfferOverview {
  /** Sicher oder bestätigt zugeordnet – zählen für Preise */
  usable: OfferRelation[];
  /** Unsichere Zuordnung (Konfidenz < 0,7) – nur Vorschlag */
  suggestions: OfferRelation[];
  /** Ohne passendes Produkt oder abgelehnt */
  other: MatchedOffer[];
}

/** Ordnet die Angebote der gewählten Läden dem Plan zu. */
export function relateOffersToPlan(
  offers: readonly MatchedOffer[],
  days: readonly PlanDayRef[],
  stores: readonly StoreId[],
): OfferOverview {
  const relate = (offer: MatchedOffer): OfferRelation => ({
    offer,
    days: offer.productId ? days.filter((d) => d.recipe.ingredients.some((i) => i.productId === offer.productId)) : [],
  });
  const inStores = offers.filter((o) => stores.includes(o.store));
  return {
    usable: inStores.filter(isUsable).map(relate),
    suggestions: inStores.filter((o) => o.matchStatus === "vorschlag" && o.productId).map(relate),
    other: inStores.filter((o) => !isUsable(o) && o.matchStatus !== "vorschlag"),
  };
}
