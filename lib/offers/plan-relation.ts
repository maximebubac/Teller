import type { Recipe } from "@/lib/core/types";
import type { Offer } from "./types";

export interface PlanDayRef {
  dayIndex: number;
  recipe: Recipe;
}

export interface OfferRelation {
  offer: Offer;
  days: PlanDayRef[];
}

/**
 * Ordnet Angebote den Plantagen zu, deren Rezepte das Produkt verwenden.
 * TODO(Etappe 3): durch das Matching-Modul mit Konfidenz-Score ersetzen
 * (Fuzzy-Matching + Synonyme + Kategorie statt fester productId).
 */
export function relateOffersToPlan(offers: readonly Offer[], days: readonly PlanDayRef[]): OfferRelation[] {
  return offers.map((offer) => ({
    offer,
    days: days.filter((d) => d.recipe.ingredients.some((i) => i.productId === offer.productId)),
  }));
}
