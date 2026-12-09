import { addDays, startOfWeek, toIsoDate } from "@/lib/core/dates";
import type { Product } from "@/lib/core/types";
import type { StoreId } from "@/lib/core/stores";
import type { Offer, OfferProvider } from "./types";

/** Prospektwoche: Montag bis Samstag der Woche von `now`. */
export function offerWeek(now: Date): { from: Date; to: Date } {
  const from = startOfWeek(now);
  return { from, to: addDays(from, 5) };
}

/** Leitet Angebote aus den Angebotspreisen der Mock-Preisbasis ab. */
export function buildMockOffers(products: readonly Product[], now: Date): Offer[] {
  const { from, to } = offerWeek(now);
  const offers: Offer[] = [];
  for (const product of products) {
    for (const [store, price] of Object.entries(product.prices) as [StoreId, Product["prices"][StoreId]][]) {
      if (!price?.offerCents || price.offerCents >= price.regularCents) continue;
      offers.push({
        id: `mock-${store}-${product.id}`,
        productId: product.id,
        store,
        name: product.name,
        priceCents: price.offerCents,
        regularCents: price.regularCents,
        packLabel: product.pack.label,
        aisle: product.aisle,
        validFrom: toIsoDate(from),
        validTo: toIsoDate(to),
        source: "mock",
      });
    }
  }
  return offers;
}

export class MockProvider implements OfferProvider {
  readonly id = "mock";
  constructor(
    private readonly products: readonly Product[],
    private readonly now: () => Date = () => new Date(),
  ) {}

  async fetchOffers(_plz: string, stores: readonly StoreId[]): Promise<Offer[]> {
    return buildMockOffers(this.products, this.now()).filter((o) => stores.includes(o.store));
  }
}
