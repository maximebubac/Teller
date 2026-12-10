import type { CatalogProduct } from "@/lib/core/types";

/**
 * Produktkatalog: was Teller einkaufen kann (Name, Gang im Markt, Packungsgröße).
 * Preise stehen getrennt in der Preisbasis (lib/prices) – je Laden, mit Quelle und Datum.
 */

const STUECK = ["Stück", "Stück"] as const;
const DOSE = ["Dose", "Dosen"] as const;
const BUND = ["Bund", "Bund"] as const;
const PACKUNG = ["Packung", "Packungen"] as const;

function p(id: string, name: string, aisle: CatalogProduct["aisle"], amount: number, unit: CatalogProduct["pack"]["unit"], label: string, noun?: readonly [string, string]): CatalogProduct {
  return { id, name, aisle, pack: { amount, unit, label, ...(noun ? { noun } : {}) } };
}

export const CATALOG: CatalogProduct[] = [
  p("paprika", "Paprika-Mix", "obst-gemuese", 500, "g", "500 g"),
  p("zucchini", "Zucchini", "obst-gemuese", 1, "stk", "1 Stück", STUECK),
  p("zwiebel", "Zwiebeln", "obst-gemuese", 1000, "g", "1 kg"),
  p("knoblauch", "Knoblauch", "obst-gemuese", 1, "stk", "1 Knolle", ["Knolle", "Knollen"] as const),
  p("brokkoli", "Brokkoli", "obst-gemuese", 1, "stk", "1 Stück", STUECK),
  p("karotten", "Karotten", "obst-gemuese", 1000, "g", "1 kg"),
  p("kartoffeln", "Kartoffeln, festkochend", "obst-gemuese", 2000, "g", "2 kg"),
  p("kuerbis", "Hokkaido-Kürbis", "obst-gemuese", 1, "stk", "1 Stück", STUECK),
  p("zitronen", "Zitronen, Bio", "obst-gemuese", 3, "stk", "3 Stück", PACKUNG),
  p("tomaten", "Cherrytomaten", "obst-gemuese", 250, "g", "250 g"),
  p("spinat", "Babyspinat", "obst-gemuese", 150, "g", "150 g"),
  p("ingwer", "Ingwer", "obst-gemuese", 150, "g", "150 g"),
  p("petersilie", "Petersilie", "obst-gemuese", 1, "stk", "1 Bund", BUND),
  p("eisberg", "Eisbergsalat", "obst-gemuese", 1, "stk", "1 Stück", STUECK),
  p("fruehlingszwiebeln", "Frühlingszwiebeln", "obst-gemuese", 1, "stk", "1 Bund", BUND),
  p("suesskartoffel", "Süßkartoffeln", "obst-gemuese", 1000, "g", "1 kg"),
  p("aepfel", "Äpfel, Elstar", "obst-gemuese", 1000, "g", "1 kg"),
  p("tortillas", "Weizentortillas", "brot", 8, "stk", "8 Stück", PACKUNG),
  p("toast", "Sandwichtoast", "brot", 500, "g", "500 g"),
  p("feta", "Feta, griechisch", "kuehlregal", 200, "g", "200 g"),
  p("parmesan", "Grana Padano", "kuehlregal", 150, "g", "150 g"),
  p("butter", "Butter", "kuehlregal", 250, "g", "250 g"),
  p("sahne", "Schlagsahne", "kuehlregal", 200, "ml", "200 ml"),
  p("eier", "Eier, Freiland", "kuehlregal", 10, "stk", "10 Stück", PACKUNG),
  p("quark", "Speisequark", "kuehlregal", 500, "g", "500 g"),
  p("cheddar", "Cheddar, Scheiben", "kuehlregal", 150, "g", "150 g"),
  p("gnocchi", "Gnocchi", "kuehlregal", 500, "g", "500 g"),
  p("mozzarella", "Mozzarella", "kuehlregal", 125, "g", "125 g"),
  p("joghurt", "Griechischer Joghurt", "kuehlregal", 500, "g", "500 g"),
  p("haehnchen", "Hähnchenbrustfilet", "fleisch-fisch", 1000, "g", "1 kg"),
  p("hack", "Rinderhack", "fleisch-fisch", 500, "g", "500 g"),
  p("lachs", "Lachsfilet, TK", "tiefkuehl", 500, "g", "500 g"),
  p("basmati", "Basmatireis", "trockenware", 1000, "g", "1 kg"),
  p("risotto", "Risottoreis", "trockenware", 500, "g", "500 g"),
  p("spaghetti", "Spaghetti", "trockenware", 500, "g", "500 g"),
  p("penne", "Penne", "trockenware", 500, "g", "500 g"),
  p("linsen", "Rote Linsen", "trockenware", 500, "g", "500 g"),
  p("reispapier", "Reispapier", "trockenware", 200, "g", "200 g"),
  p("kidney", "Kidneybohnen", "konserven", 400, "g", "400 g", DOSE),
  p("tomaten-dose", "Gehackte Tomaten", "konserven", 400, "g", "400 g", DOSE),
  p("kokosmilch", "Kokosmilch", "konserven", 400, "ml", "400 ml", DOSE),
  p("mais", "Mais", "konserven", 285, "g", "285 g", DOSE),
  p("kichererbsen", "Kichererbsen", "konserven", 400, "g", "400 g", DOSE),
  p("passata", "Passata", "konserven", 500, "g", "500 g", ["Flasche", "Flaschen"] as const),
  p("teriyaki", "Teriyaki-Sauce", "saucen-gewuerze", 250, "ml", "250 ml", ["Flasche", "Flaschen"] as const),
  p("currypaste", "Rote Currypaste", "saucen-gewuerze", 100, "g", "100 g", ["Glas", "Gläser"] as const),
  // Erweiterung: mehr Fleisch, Fisch, Gemüse und Käse für Abwechslung
  p("rinderhuefte", "Rinderhüftsteak", "fleisch-fisch", 400, "g", "400 g"),
  p("schweinefilet", "Schweinefilet", "fleisch-fisch", 500, "g", "500 g"),
  p("schnitzel", "Schweineschnitzel", "fleisch-fisch", 500, "g", "500 g"),
  p("haehnchenschenkel", "Hähnchenschenkel", "fleisch-fisch", 1000, "g", "1 kg"),
  p("putenbrust", "Putenbrustfilet", "fleisch-fisch", 500, "g", "500 g"),
  p("gulasch", "Rindergulasch", "fleisch-fisch", 500, "g", "500 g"),
  p("bratwurst", "Bratwürste", "fleisch-fisch", 400, "g", "400 g"),
  p("speck", "Speckwürfel", "fleisch-fisch", 125, "g", "125 g"),
  p("chorizo", "Chorizo", "fleisch-fisch", 200, "g", "200 g"),
  p("schinken", "Kochschinken", "kuehlregal", 200, "g", "200 g"),
  p("garnelen", "Garnelen, TK", "tiefkuehl", 400, "g", "400 g"),
  p("kabeljau", "Kabeljaufilet, TK", "tiefkuehl", 400, "g", "400 g"),
  p("erbsen", "Erbsen, TK", "tiefkuehl", 750, "g", "750 g"),
  p("thunfisch", "Thunfisch, naturell", "konserven", 150, "g", "150 g", DOSE),
  p("champignons", "Champignons", "obst-gemuese", 400, "g", "400 g"),
  p("lauch", "Lauch", "obst-gemuese", 1, "stk", "1 Stange", ["Stange", "Stangen"] as const),
  p("aubergine", "Aubergine", "obst-gemuese", 1, "stk", "1 Stück", STUECK),
  p("gurke", "Salatgurke", "obst-gemuese", 1, "stk", "1 Stück", STUECK),
  p("avocado", "Avocado", "obst-gemuese", 1, "stk", "1 Stück", STUECK),
  p("spitzkohl", "Spitzkohl", "obst-gemuese", 1, "stk", "1 Stück", STUECK),
  p("blumenkohl", "Blumenkohl", "obst-gemuese", 1, "stk", "1 Stück", STUECK),
  p("limetten", "Limetten", "obst-gemuese", 4, "stk", "4 Stück", PACKUNG),
  p("basilikum", "Basilikum, Topf", "obst-gemuese", 1, "stk", "1 Topf", ["Topf", "Töpfe"] as const),
  p("rucola", "Rucola", "obst-gemuese", 125, "g", "125 g"),
  p("burgerbroetchen", "Burger-Brötchen", "brot", 4, "stk", "4 Stück", PACKUNG),
  p("baguette", "Baguette", "brot", 1, "stk", "1 Stück", STUECK),
  p("creme-fraiche", "Crème fraîche", "kuehlregal", 200, "g", "200 g"),
  p("frischkaese", "Frischkäse", "kuehlregal", 200, "g", "200 g"),
  p("reibekaese", "Reibekäse, Gouda", "kuehlregal", 200, "g", "200 g"),
  p("burrata", "Burrata", "kuehlregal", 125, "g", "125 g"),
  p("halloumi", "Halloumi", "kuehlregal", 250, "g", "250 g"),
  p("tofu", "Tofu, natur", "kuehlregal", 400, "g", "400 g"),
  p("milch", "Milch, 3,5 %", "kuehlregal", 1000, "ml", "1 l", ["Packung", "Packungen"] as const),
  p("tortelloni", "Tortelloni", "kuehlregal", 500, "g", "500 g"),
  p("pizzateig", "Pizzateig, frisch", "kuehlregal", 400, "g", "400 g"),
  p("couscous", "Couscous", "trockenware", 500, "g", "500 g"),
  p("mie-nudeln", "Mie-Nudeln", "trockenware", 250, "g", "250 g"),
  p("lasagne", "Lasagneplatten", "trockenware", 500, "g", "500 g"),
  p("weisse-bohnen", "Weiße Bohnen", "konserven", 400, "g", "400 g", DOSE),
  p("oliven", "Oliven, schwarz", "konserven", 150, "g", "150 g", ["Glas", "Gläser"] as const),
  p("pesto", "Pesto Genovese", "saucen-gewuerze", 190, "g", "190 g", ["Glas", "Gläser"] as const),
];

export const CATALOG_BY_ID: ReadonlyMap<string, CatalogProduct> = new Map(CATALOG.map((p) => [p.id, p]));
