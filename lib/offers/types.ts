import type { AisleId } from "@/lib/core/types";
import type { StoreId } from "@/lib/core/stores";

/**
 * Einheitliches Angebots-Schema aller Quellen.
 * TODO(Etappe 3): als Zod-Schema definieren und jede Quelle beim Import validieren.
 */
export interface Offer {
  id: string;
  /** Zugeordnetes Produkt der Preisbasis (Matching folgt in Etappe 3) */
  productId: string;
  store: StoreId;
  name: string;
  brand?: string;
  priceCents: number;
  regularCents: number;
  packLabel: string;
  aisle: AisleId;
  /** YYYY-MM-DD */
  validFrom: string;
  validTo: string;
  imageUrl?: string;
  source: string;
}

export interface OfferProvider {
  readonly id: string;
  fetchOffers(plz: string, stores: readonly StoreId[]): Promise<Offer[]>;
}
