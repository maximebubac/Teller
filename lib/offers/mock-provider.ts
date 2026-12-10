import { addDays, startOfWeek, toIsoDate } from "@/lib/core/dates";
import type { StoreId } from "@/lib/core/stores";
import type { Offer, OfferCategory, OfferProvider } from "./types";

/** Prospektwoche: Montag bis Samstag der Woche von `now`. */
export function offerWeek(now: Date): { from: Date; to: Date } {
  const from = startOfWeek(now);
  return { from, to: addDays(from, 5) };
}

type Row = [store: StoreId, name: string, price: number, old: number | null, qty: number, unit: Offer["unit"], category: OfferCategory, brand?: string];

/**
 * Testdaten im Stil echter Prospekte: Namen weichen bewusst vom Katalog ab
 * („Hähnchen-Brustfilets, frisch“), dazu Non-Food und knifflige Fälle für das Matching.
 * Keine echten Angebote – nur zum Bauen und Testen.
 */
const MOCK_ROWS: Row[] = [
  // REWE
  ["rewe", "Brokkoli, Klasse I", 99, 149, 1, "stk", "obst-gemuese"],
  ["rewe", "Cherry-Rispentomaten", 129, 199, 250, "g", "obst-gemuese"],
  ["rewe", "Griechischer Feta g.U.", 149, 229, 200, "g", "kuehlregal"],
  ["rewe", "Gnocchi di patate", 129, 179, 500, "g", "kuehlregal"],
  ["rewe", "Mozzarella Classic", 69, 99, 125, "g", "kuehlregal"],
  ["rewe", "Spaghetti No. 5", 79, 129, 500, "g", "trockenware"],
  ["rewe", "Lachs-Frischkäse", 149, 199, 175, "g", "kuehlregal"],
  // Lidl
  ["lidl", "Babyspinat, gewaschen", 99, 139, 150, "g", "obst-gemuese"],
  ["lidl", "Joghurt nach griechischer Art 10 %", 129, 189, 500, "g", "kuehlregal"],
  ["lidl", "Hähnchen-Brustfilets, frisch", 699, 999, 1, "kg", "fleisch-fisch"],
  ["lidl", "Kidney-Bohnen", 59, 89, 400, "g", "konserven"],
  ["lidl", "Bananen", 119, 149, 1, "kg", "obst-gemuese"],
  // Aldi
  ["aldi", "Süßkartoffeln aus Spanien", 179, 249, 1, "kg", "obst-gemuese"],
  ["aldi", "Tafeläpfel Elstar", 149, 199, 1, "kg", "obst-gemuese"],
  ["aldi", "Cheddar-Scheiben", 119, 149, 150, "g", "kuehlregal"],
  ["aldi", "Rinderhackfleisch", 349, 449, 500, "g", "fleisch-fisch"],
  ["aldi", "Atlantik-Lachsfilets, tiefgefroren", 549, 799, 500, "g", "tiefkuehl"],
  ["aldi", "Kokos-Duschgel", 89, 129, 250, "ml", "drogerie"],
  // Edeka
  ["edeka", "Paprika rot/gelb/grün", 199, 299, 500, "g", "obst-gemuese"],
  ["edeka", "Hokkaidokürbis", 149, 199, 1, "stk", "obst-gemuese"],
  ["edeka", "Deutsche Markenbutter", 179, 259, 250, "g", "kuehlregal"],
  ["edeka", "Hackfleisch vom Rind", 449, 599, 500, "g", "fleisch-fisch"],
  ["edeka", "Kokosnussmilch", 129, 189, 400, "ml", "konserven"],
  ["edeka", "Kaffee, gemahlen", 499, 699, 500, "g", "getraenke"],
  // Penny
  ["penny", "Zwiebeln, gelb", 149, 229, 2, "kg", "obst-gemuese"],
  ["penny", "Rote Linsen", 129, 189, 500, "g", "trockenware"],
  ["penny", "Snack-Paprika", 149, 199, 250, "g", "obst-gemuese"],
  // Kaufland
  ["kaufland", "Hähnchenbrustfilet", 599, 749, 600, "g", "fleisch-fisch"],
  ["kaufland", "Basmati-Reis", 199, 279, 1, "kg", "trockenware"],
  ["kaufland", "Feta-Würfel in Kräuteröl", 179, 229, 200, "g", "kuehlregal"],
];

function slug(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Rohdaten wie von einer Quelle – noch unvalidiert und ohne Zuordnung. */
export function buildMockOffers(now: Date): Offer[] {
  const { from, to } = offerWeek(now);
  return MOCK_ROWS.map(([store, name, price, old, quantity, unit, category, brand]) => ({
    id: `mock-${store}-${slug(name)}`,
    store,
    name,
    ...(brand ? { brand } : {}),
    priceCents: price,
    ...(old ? { oldPriceCents: old } : {}),
    quantity,
    unit,
    validFrom: toIsoDate(from),
    validTo: toIsoDate(to),
    category,
    source: "Testdaten",
  }));
}

export class MockProvider implements OfferProvider {
  readonly id = "mock";
  readonly label = "Testdaten";
  constructor(private readonly now: () => Date = () => new Date()) {}

  async fetchOffers(_plz: string, stores: readonly StoreId[]): Promise<unknown[]> {
    return buildMockOffers(this.now()).filter((o) => stores.includes(o.store));
  }
}
