import { formatEuro } from "@/lib/core/format";
import { baseQuantity, unitPriceCents, type Offer } from "./types";

function num(value: number): string {
  return new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 }).format(value);
}

/** „500 g“, „1 kg“, „1,5 l“, „1 Stück“ */
export function offerQuantityLabel(offer: Pick<Offer, "quantity" | "unit">): string {
  if (offer.unit === "stk") return offer.quantity === 1 ? "1 Stück" : `${num(offer.quantity)} Stück`;
  return `${num(offer.quantity)} ${offer.unit}`;
}

/** Grundpreis „7,45 €/kg“ bzw. „0,99 €/Stück“ */
export function offerUnitPriceLabel(offer: Pick<Offer, "quantity" | "unit" | "priceCents" | "unitPriceCents">): string {
  const unit = baseQuantity(offer).unit;
  return `${formatEuro(unitPriceCents(offer))}/${unit === "g" ? "kg" : unit === "ml" ? "l" : "Stück"}`;
}
