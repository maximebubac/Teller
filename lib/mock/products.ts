import type { AisleId, BaseUnit, Product, StorePrice } from "@/lib/core/types";
import type { StoreId } from "@/lib/core/stores";

/**
 * Mock-Preisbasis für Etappe 1.
 *
 * TODO(Etappe 3): durch die gepflegte Seed-Tabelle in /lib/prices ersetzen
 * (Quelle + Datum je Wert, Korrekturen durch Nutzer, Aktualisierung durch Angebote).
 * Die Werte hier sind plausible Richtwerte, keine echten Ladenpreise.
 */

type PriceSpec = number | { r: number; o?: number; est?: true };
type CoreStores = "rewe" | "lidl" | "aldi" | "edeka";

function toStorePrice(spec: PriceSpec): StorePrice {
  if (typeof spec === "number") return { regularCents: spec };
  return { regularCents: spec.r, offerCents: spec.o, estimated: spec.est };
}

/** Rundet auf eine typische Preisendung (…,x9). */
function psychological(cents: number): number {
  return Math.max(19, Math.round(cents / 10) * 10 - 1);
}

function product(
  id: string,
  name: string,
  aisle: AisleId,
  pack: [amount: number, unit: BaseUnit, label: string, noun?: readonly [string, string]],
  prices: Partial<Record<CoreStores, PriceSpec>>,
): Product {
  const storePrices: Partial<Record<StoreId, StorePrice>> = {};
  for (const [store, spec] of Object.entries(prices) as [CoreStores, PriceSpec][]) {
    storePrices[store] = toStorePrice(spec);
  }
  // Penny und Kaufland: bisher keine gesehenen Preise – aus Lidl bzw. REWE geschätzt.
  // TODO(Etappe 3): echte Startwerte in der Seed-Tabelle pflegen.
  if (storePrices.lidl) {
    storePrices.penny = {
      regularCents: psychological(storePrices.lidl.regularCents * 1.04),
      estimated: true,
    };
  }
  if (storePrices.rewe) {
    storePrices.kaufland = {
      regularCents: psychological(storePrices.rewe.regularCents * 0.95),
      estimated: true,
    };
  }
  const [amount, unit, label, noun] = pack;
  return { id, name, aisle, pack: { amount, unit, label, noun }, prices: storePrices };
}

const STUECK = ["Stück", "Stück"] as const;
const DOSE = ["Dose", "Dosen"] as const;
const BUND = ["Bund", "Bund"] as const;
const PACKUNG = ["Packung", "Packungen"] as const;

export const PRODUCTS: Product[] = [
  // Obst & Gemüse
  product("paprika", "Paprika-Mix", "obst-gemuese", [500, "g", "500 g"], {
    rewe: 249, lidl: 219, aldi: 219, edeka: { r: 299, o: 199 },
  }),
  product("zucchini", "Zucchini", "obst-gemuese", [1, "stk", "1 Stück", STUECK], {
    rewe: 89, lidl: 69, aldi: 69, edeka: 99,
  }),
  product("zwiebel", "Zwiebeln", "obst-gemuese", [1000, "g", "1 kg"], {
    rewe: 149, lidl: 119, aldi: 119, edeka: 169,
  }),
  product("knoblauch", "Knoblauch", "obst-gemuese", [1, "stk", "1 Knolle", ["Knolle", "Knollen"]], {
    rewe: 49, lidl: 39, aldi: 39, edeka: 59,
  }),
  product("brokkoli", "Brokkoli", "obst-gemuese", [1, "stk", "1 Stück", STUECK], {
    rewe: { r: 149, o: 99 }, lidl: 129, aldi: 119, edeka: 169,
  }),
  product("karotten", "Karotten", "obst-gemuese", [1000, "g", "1 kg"], {
    rewe: 129, lidl: 99, aldi: 99, edeka: 149,
  }),
  product("kartoffeln", "Kartoffeln, festkochend", "obst-gemuese", [2000, "g", "2 kg"], {
    rewe: 299, lidl: 249, aldi: 249, edeka: 349,
  }),
  product("kuerbis", "Hokkaido-Kürbis", "obst-gemuese", [1, "stk", "1 Stück", STUECK], {
    rewe: 179, lidl: 169, aldi: 159, edeka: { r: 199, o: 149 },
  }),
  product("zitronen", "Zitronen, Bio", "obst-gemuese", [3, "stk", "3 Stück", PACKUNG], {
    rewe: 169, lidl: 149, aldi: 149, edeka: 189,
  }),
  product("tomaten", "Cherrytomaten", "obst-gemuese", [250, "g", "250 g"], {
    rewe: { r: 199, o: 129 }, lidl: 149, aldi: 149, edeka: 219,
  }),
  product("spinat", "Babyspinat", "obst-gemuese", [150, "g", "150 g"], {
    rewe: 179, lidl: { r: 139, o: 99 }, aldi: 139, edeka: 199,
  }),
  product("ingwer", "Ingwer", "obst-gemuese", [150, "g", "150 g"], {
    rewe: 99, lidl: 79, aldi: { r: 79, est: true }, edeka: 119,
  }),
  product("petersilie", "Petersilie", "obst-gemuese", [1, "stk", "1 Bund", BUND], {
    rewe: 99, lidl: 79, aldi: 79, edeka: 119,
  }),
  product("eisberg", "Eisbergsalat", "obst-gemuese", [1, "stk", "1 Stück", STUECK], {
    rewe: 99, lidl: 79, aldi: 79, edeka: 119,
  }),
  product("fruehlingszwiebeln", "Frühlingszwiebeln", "obst-gemuese", [1, "stk", "1 Bund", BUND], {
    rewe: 69, lidl: 49, aldi: 49, edeka: 79,
  }),
  product("suesskartoffel", "Süßkartoffeln", "obst-gemuese", [1000, "g", "1 kg"], {
    rewe: 299, lidl: 249, aldi: { r: 249, o: 179 }, edeka: 349,
  }),
  product("aepfel", "Äpfel, Elstar", "obst-gemuese", [1000, "g", "1 kg"], {
    rewe: 249, lidl: 199, aldi: { r: 199, o: 149 }, edeka: 269,
  }),

  // Brot & Backwaren
  product("tortillas", "Weizentortillas", "brot", [8, "stk", "8 Stück", PACKUNG], {
    rewe: 179, lidl: 129, aldi: 129, edeka: 199,
  }),
  product("toast", "Sandwichtoast", "brot", [500, "g", "500 g"], {
    rewe: 149, lidl: 99, aldi: 99, edeka: 169,
  }),

  // Kühlregal
  product("feta", "Feta, griechisch", "kuehlregal", [200, "g", "200 g"], {
    rewe: { r: 229, o: 149 }, lidl: 199, aldi: 189, edeka: { r: 249, est: true },
  }),
  product("parmesan", "Grana Padano", "kuehlregal", [150, "g", "150 g"], {
    rewe: 299, lidl: 239, aldi: 229, edeka: 329,
  }),
  product("butter", "Butter", "kuehlregal", [250, "g", "250 g"], {
    rewe: 239, lidl: 219, aldi: 219, edeka: { r: 259, o: 179 },
  }),
  product("sahne", "Schlagsahne", "kuehlregal", [200, "ml", "200 ml"], {
    rewe: 89, lidl: 69, aldi: 69, edeka: 99,
  }),
  product("eier", "Eier, Freiland", "kuehlregal", [10, "stk", "10 Stück", PACKUNG], {
    rewe: 329, lidl: 279, aldi: 279, edeka: 349,
  }),
  product("quark", "Speisequark", "kuehlregal", [500, "g", "500 g"], {
    rewe: 129, lidl: 99, aldi: 99, edeka: 149,
  }),
  product("cheddar", "Cheddar, Scheiben", "kuehlregal", [150, "g", "150 g"], {
    rewe: 199, lidl: 159, aldi: { r: 149, o: 119 }, edeka: 229,
  }),
  product("gnocchi", "Gnocchi", "kuehlregal", [500, "g", "500 g"], {
    rewe: { r: 179, o: 129 }, lidl: 139, aldi: 129, edeka: 199,
  }),
  product("mozzarella", "Mozzarella", "kuehlregal", [125, "g", "125 g"], {
    rewe: { r: 99, o: 69 }, lidl: 79, aldi: 79, edeka: 109,
  }),
  product("joghurt", "Griechischer Joghurt", "kuehlregal", [500, "g", "500 g"], {
    rewe: 229, lidl: { r: 189, o: 129 }, aldi: 179, edeka: 249,
  }),

  // Fleisch & Fisch
  product("haehnchen", "Hähnchenbrustfilet", "fleisch-fisch", [1000, "g", "1 kg"], {
    rewe: 1199, lidl: { r: 999, o: 699 }, aldi: 999, edeka: 1299,
  }),
  product("hack", "Rinderhack", "fleisch-fisch", [500, "g", "500 g"], {
    rewe: 549, lidl: 449, aldi: { r: 449, o: 349 }, edeka: { r: 599, o: 449 },
  }),

  // Tiefkühl
  product("lachs", "Lachsfilet, TK", "tiefkuehl", [500, "g", "500 g"], {
    rewe: 899, lidl: 799, aldi: { r: 799, o: 549 }, edeka: { r: 949, est: true },
  }),

  // Trockenware
  product("basmati", "Basmatireis", "trockenware", [1000, "g", "1 kg"], {
    rewe: 299, lidl: 229, aldi: 229, edeka: 329,
  }),
  product("risotto", "Risottoreis", "trockenware", [500, "g", "500 g"], {
    rewe: 229, lidl: 179, aldi: 179, edeka: 249,
  }),
  product("spaghetti", "Spaghetti", "trockenware", [500, "g", "500 g"], {
    rewe: { r: 129, o: 79 }, lidl: 89, aldi: 89, edeka: 149,
  }),
  product("penne", "Penne", "trockenware", [500, "g", "500 g"], {
    rewe: 129, lidl: 89, aldi: 89, edeka: 149,
  }),
  product("linsen", "Rote Linsen", "trockenware", [500, "g", "500 g"], {
    rewe: 229, lidl: 179, aldi: 169, edeka: 249,
  }),
  // Bewusst nicht bei Lidl/Aldi geführt – zeigt, wie fehlende Artikel behandelt werden.
  product("reispapier", "Reispapier", "trockenware", [200, "g", "200 g"], {
    rewe: 249, edeka: 279,
  }),

  // Konserven
  product("kidney", "Kidneybohnen", "konserven", [400, "g", "400 g", DOSE], {
    rewe: 99, lidl: { r: 89, o: 59 }, aldi: 79, edeka: 109,
  }),
  product("tomaten-dose", "Gehackte Tomaten", "konserven", [400, "g", "400 g", DOSE], {
    rewe: 79, lidl: 59, aldi: 55, edeka: 89,
  }),
  product("kokosmilch", "Kokosmilch", "konserven", [400, "ml", "400 ml", DOSE], {
    rewe: 169, lidl: 119, aldi: 119, edeka: { r: 189, o: 129 },
  }),
  product("mais", "Mais", "konserven", [285, "g", "285 g", DOSE], {
    rewe: 99, lidl: 69, aldi: 69, edeka: 109,
  }),
  product("kichererbsen", "Kichererbsen", "konserven", [400, "g", "400 g", DOSE], {
    rewe: 99, lidl: 69, aldi: 69, edeka: 109,
  }),
  product("passata", "Passata", "konserven", [500, "g", "500 g", ["Flasche", "Flaschen"]], {
    rewe: 99, lidl: 69, aldi: 65, edeka: 119,
  }),

  // Saucen & Gewürze
  product("teriyaki", "Teriyaki-Sauce", "saucen-gewuerze", [250, "ml", "250 ml", ["Flasche", "Flaschen"]], {
    rewe: 249, lidl: { r: 199, est: true }, aldi: { r: 199, est: true }, edeka: 279,
  }),
  product("currypaste", "Rote Currypaste", "saucen-gewuerze", [100, "g", "100 g", ["Glas", "Gläser"]], {
    rewe: 229, lidl: 179, aldi: { r: 179, est: true }, edeka: 249,
  }),
];

export const PRODUCT_BY_ID: ReadonlyMap<string, Product> = new Map(
  PRODUCTS.map((p) => [p.id, p]),
);
