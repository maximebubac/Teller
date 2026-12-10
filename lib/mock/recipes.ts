import type { Ingredient, Recipe } from "@/lib/core/types";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";
import { inferDiet } from "@/lib/recipes/classify";
import { parseIngredient } from "@/lib/recipes/ingredient-parser";
import { normalizeIngredient } from "@/lib/recipes/normalize";
import { TELLER_RECIPES, type RecipeDef } from "./teller-recipes";

/**
 * Teller-Sammlung: mitgelieferte Rezepte, von Teller selbst geschrieben (keine Kopien fremder Seiten).
 * Sie füllen die Bibliothek beim Start und werden bei neuen Versionen nachgezogen (lib/db/seed.ts).
 * Bewusst ohne Links: Es gibt keine Originalquelle, auf die verwiesen werden könnte.
 */

export const TELLER_SOURCE: Recipe["source"] = { kind: "teller", name: "Teller-Rezept", url: "" };

/** Einkaufbare Zutat. `baseQty` ist die Menge in der Basiseinheit des Produkts. */
function buy(
  amount: number | null,
  unit: string,
  name: string,
  productId: string,
  baseQty: number,
): Ingredient {
  return { amount, unit, name, productId, baseQty };
}

/** Basis-Vorrat – wird nicht eingekauft. */
function pantry(amount: number | null, unit: string, name: string): Ingredient {
  return { amount, unit, name, baseQty: 0, pantry: true };
}


const BASE_RECIPES: Recipe[] = [
  {
    id: "ofengemuese-feta",
    title: "Ofengemüse mit Feta",
    shortTitle: "Ofengemüse",
    minutes: 35,
    servings: 2,
    diet: ["vegetarisch"],
    kind: "ofen",
    source: TELLER_SOURCE,
    ingredients: [
      buy(250, "g", "Paprika", "paprika", 250),
      buy(1, "", "Zucchini", "zucchini", 1),
      buy(1, "", "rote Zwiebel", "zwiebel", 150),
      buy(200, "g", "Cherrytomaten", "tomaten", 200),
      buy(200, "g", "Feta", "feta", 200),
      pantry(3, "EL", "Olivenöl"),
      pantry(1, "TL", "Oregano"),
      pantry(null, "", "Salz, Pfeffer"),
    ],
    steps: [
      "Ofen auf 200 °C Umluft vorheizen.",
      "Paprika, Zucchini und Zwiebel in mundgerechte Stücke schneiden, mit Tomaten, Öl, Oregano, Salz und Pfeffer mischen.",
      "Auf einem Blech verteilen, Feta in die Mitte legen und 25 Minuten backen.",
      "Feta grob zerdrücken und mit dem Gemüse vermengen.",
    ],
  },
  {
    id: "linsen-dal",
    title: "Linsen-Dal mit Reis",
    shortTitle: "Linsen-Dal",
    minutes: 30,
    servings: 2,
    diet: ["vegetarisch", "vegan"],
    kind: "curry",
    source: TELLER_SOURCE,
    ingredients: [
      buy(200, "g", "Rote Linsen", "linsen", 200),
      buy(150, "g", "Basmatireis", "basmati", 150),
      buy(1, "", "Zwiebel", "zwiebel", 150),
      buy(2, "Zehen", "Knoblauch", "knoblauch", 0.2),
      buy(20, "g", "Ingwer", "ingwer", 20),
      buy(400, "ml", "Kokosmilch", "kokosmilch", 400),
      buy(1, "Dose", "Gehackte Tomaten", "tomaten-dose", 400),
      buy(50, "g", "Babyspinat", "spinat", 50),
      pantry(2, "TL", "Currypulver"),
      pantry(null, "", "Salz"),
    ],
    steps: [
      "Zwiebel, Knoblauch und Ingwer fein hacken und in etwas Öl anschwitzen.",
      "Currypulver kurz mitrösten, Linsen, Tomaten und Kokosmilch zugeben.",
      "20 Minuten sanft köcheln lassen, dabei gelegentlich umrühren.",
      "Reis nach Packungsanweisung kochen. Spinat unter das Dal heben und salzen.",
    ],
  },
  {
    id: "teriyaki-bowl",
    title: "Hähnchen-Teriyaki-Bowl",
    shortTitle: "Teriyaki-Bowl",
    minutes: 25,
    servings: 2,
    diet: [],
    kind: "bowl",
    source: TELLER_SOURCE,
    ingredients: [
      buy(400, "g", "Hähnchenbrust", "haehnchen", 400),
      buy(150, "g", "Basmatireis", "basmati", 150),
      buy(1, "", "Brokkoli", "brokkoli", 1),
      buy(2, "", "Karotten", "karotten", 160),
      buy(4, "EL", "Teriyaki-Sauce", "teriyaki", 60),
      buy(2, "", "Frühlingszwiebeln", "fruehlingszwiebeln", 0.3),
      pantry(1, "EL", "Sesam"),
    ],
    steps: [
      "Reis nach Packungsanweisung kochen.",
      "Hähnchen in Streifen schneiden und in einer heißen Pfanne goldbraun braten.",
      "Brokkoli und Karotten 4 Minuten mitbraten, mit Teriyaki-Sauce ablöschen.",
      "Auf Reis anrichten, mit Frühlingszwiebeln und Sesam bestreuen.",
    ],
  },
  {
    id: "pasta-limone",
    title: "Pasta al Limone",
    shortTitle: "Pasta al Limone",
    minutes: 20,
    servings: 2,
    diet: ["vegetarisch"],
    kind: "pasta",
    source: TELLER_SOURCE,
    ingredients: [
      buy(250, "g", "Spaghetti", "spaghetti", 250),
      buy(1, "", "Bio-Zitrone", "zitronen", 1),
      buy(50, "g", "Grana Padano", "parmesan", 50),
      buy(30, "g", "Butter", "butter", 30),
      buy(100, "ml", "Sahne", "sahne", 100),
      pantry(null, "", "Salz, Pfeffer"),
    ],
    steps: [
      "Spaghetti in reichlich Salzwasser al dente kochen.",
      "Zitronenschale abreiben, Saft auspressen.",
      "Butter schmelzen, Sahne und Zitronenschale zugeben und kurz aufkochen.",
      "Pasta mit etwas Kochwasser, Zitronensaft und Käse in der Sauce schwenken.",
    ],
  },
  {
    id: "lachs-stampf",
    title: "Lachs mit Kartoffelstampf",
    shortTitle: "Lachs mit Stampf",
    minutes: 35,
    servings: 2,
    diet: [],
    kind: "fisch",
    source: TELLER_SOURCE,
    ingredients: [
      buy(2, "", "Lachsfilets (TK)", "lachs", 250),
      buy(600, "g", "Kartoffeln", "kartoffeln", 600),
      buy(50, "g", "Butter", "butter", 50),
      buy(100, "ml", "Sahne", "sahne", 100),
      buy(100, "g", "Babyspinat", "spinat", 100),
      buy(0.5, "", "Bio-Zitrone", "zitronen", 0.5),
      pantry(null, "", "Salz, Muskat"),
    ],
    steps: [
      "Lachs nach Packungsanweisung auftauen.",
      "Kartoffeln schälen, in Salzwasser 20 Minuten weich kochen.",
      "Abgießen, mit Butter und warmer Sahne stampfen, mit Salz und Muskat würzen.",
      "Lachs je Seite 3 Minuten braten, Spinat in der Pfanne zusammenfallen lassen. Mit Zitrone servieren.",
    ],
  },
  {
    id: "chili-sin-carne",
    title: "Chili sin Carne",
    shortTitle: "Chili sin Carne",
    minutes: 40,
    servings: 2,
    diet: ["vegetarisch", "vegan"],
    kind: "eintopf",
    source: TELLER_SOURCE,
    ingredients: [
      buy(2, "Dosen", "Kidneybohnen", "kidney", 800),
      buy(1, "Dose", "Mais", "mais", 285),
      buy(1, "Dose", "Gehackte Tomaten", "tomaten-dose", 400),
      buy(250, "g", "Paprika", "paprika", 250),
      buy(1, "", "Zwiebel", "zwiebel", 150),
      buy(2, "Zehen", "Knoblauch", "knoblauch", 0.2),
      pantry(1, "TL", "Kreuzkümmel"),
      pantry(1, "TL", "Chiliflocken"),
      pantry(null, "", "Salz"),
    ],
    steps: [
      "Zwiebel, Knoblauch und Paprika würfeln und in Öl anbraten.",
      "Gewürze kurz mitrösten, Tomaten zugeben.",
      "Bohnen und Mais abspülen, zugeben und 25 Minuten köcheln lassen.",
      "Abschmecken und servieren.",
    ],
  },
  {
    id: "kuerbisrisotto",
    title: "Kürbisrisotto",
    shortTitle: "Kürbisrisotto",
    minutes: 45,
    servings: 2,
    diet: ["vegetarisch"],
    kind: "risotto",
    source: TELLER_SOURCE,
    ingredients: [
      buy(0.5, "", "Hokkaido-Kürbis", "kuerbis", 0.5),
      buy(200, "g", "Risottoreis", "risotto", 200),
      buy(1, "", "Zwiebel", "zwiebel", 150),
      buy(40, "g", "Grana Padano", "parmesan", 40),
      buy(20, "g", "Butter", "butter", 20),
      pantry(800, "ml", "Gemüsebrühe"),
    ],
    steps: [
      "Kürbis entkernen und klein würfeln, Zwiebel fein hacken.",
      "Zwiebel in Butter glasig dünsten, Reis zugeben und kurz anrösten.",
      "Kürbis zugeben, nach und nach heiße Brühe angießen und 20 Minuten rühren.",
      "Käse unterziehen und kurz ruhen lassen.",
    ],
  },

  // Alternativen zum Tauschen
  {
    id: "shakshuka",
    title: "Shakshuka",
    shortTitle: "Shakshuka",
    minutes: 25,
    servings: 2,
    diet: ["vegetarisch"],
    kind: "eier",
    source: TELLER_SOURCE,
    ingredients: [
      buy(4, "", "Eier", "eier", 4),
      buy(1, "Dose", "Gehackte Tomaten", "tomaten-dose", 400),
      buy(250, "g", "Paprika", "paprika", 250),
      buy(1, "", "Zwiebel", "zwiebel", 150),
      buy(2, "Zehen", "Knoblauch", "knoblauch", 0.2),
      buy(50, "g", "Feta", "feta", 50),
      buy(4, "Scheiben", "Toast", "toast", 160),
      pantry(1, "TL", "Kreuzkümmel"),
    ],
    steps: [
      "Zwiebel, Knoblauch und Paprika in einer Pfanne weich dünsten.",
      "Tomaten und Kreuzkümmel zugeben, 10 Minuten einkochen.",
      "Vier Mulden formen, Eier hineinschlagen und zugedeckt stocken lassen.",
      "Mit Feta bestreuen und mit geröstetem Toast servieren.",
    ],
  },
  {
    id: "suesskartoffel-curry",
    title: "Süßkartoffel-Kichererbsen-Curry",
    shortTitle: "Süßkartoffel-Curry",
    minutes: 35,
    servings: 2,
    diet: ["vegetarisch", "vegan"],
    kind: "curry",
    source: TELLER_SOURCE,
    ingredients: [
      buy(500, "g", "Süßkartoffeln", "suesskartoffel", 500),
      buy(1, "Dose", "Kichererbsen", "kichererbsen", 400),
      buy(400, "ml", "Kokosmilch", "kokosmilch", 400),
      buy(2, "EL", "Rote Currypaste", "currypaste", 30),
      buy(100, "g", "Babyspinat", "spinat", 100),
      buy(150, "g", "Basmatireis", "basmati", 150),
      buy(1, "", "Zwiebel", "zwiebel", 150),
    ],
    steps: [
      "Zwiebel anschwitzen, Currypaste kurz mitrösten.",
      "Süßkartoffel würfeln, mit Kokosmilch zugeben und 15 Minuten köcheln.",
      "Kichererbsen und Spinat unterheben, Reis dazu servieren.",
    ],
  },
  {
    id: "haehnchen-fajitas",
    title: "Hähnchen-Fajitas",
    shortTitle: "Fajitas",
    minutes: 25,
    servings: 2,
    diet: [],
    kind: "wrap",
    source: TELLER_SOURCE,
    ingredients: [
      buy(300, "g", "Hähnchenbrust", "haehnchen", 300),
      buy(250, "g", "Paprika", "paprika", 250),
      buy(1, "", "Zwiebel", "zwiebel", 150),
      buy(6, "", "Weizentortillas", "tortillas", 6),
      buy(100, "g", "Speisequark", "quark", 100),
      buy(0.5, "", "Eisbergsalat", "eisberg", 0.5),
      pantry(1, "TL", "Paprikapulver"),
    ],
    steps: [
      "Hähnchen, Paprika und Zwiebel in Streifen schneiden.",
      "Scharf anbraten und mit Paprikapulver würzen.",
      "In warmen Tortillas mit Salat und Quark servieren.",
    ],
  },
  {
    id: "ofenkartoffeln-quark",
    title: "Ofenkartoffeln mit Kräuterquark",
    shortTitle: "Ofenkartoffeln",
    minutes: 50,
    servings: 2,
    diet: ["vegetarisch"],
    kind: "ofen",
    source: TELLER_SOURCE,
    ingredients: [
      buy(800, "g", "Kartoffeln", "kartoffeln", 800),
      buy(250, "g", "Speisequark", "quark", 250),
      buy(0.5, "Bund", "Frühlingszwiebeln", "fruehlingszwiebeln", 0.5),
      buy(0.5, "Bund", "Petersilie", "petersilie", 0.5),
      buy(0.5, "", "Eisbergsalat", "eisberg", 0.5),
      pantry(2, "EL", "Olivenöl"),
    ],
    steps: [
      "Kartoffeln halbieren, mit Öl und Salz bei 200 °C 40 Minuten backen.",
      "Quark mit gehackten Kräutern und Frühlingszwiebeln verrühren.",
      "Mit Salat servieren.",
    ],
  },
  {
    id: "tomatensuppe",
    title: "Tomatensuppe mit Grilled Cheese",
    shortTitle: "Tomatensuppe",
    minutes: 30,
    servings: 2,
    diet: ["vegetarisch"],
    kind: "suppe",
    source: TELLER_SOURCE,
    ingredients: [
      buy(1000, "g", "Passata", "passata", 1000),
      buy(1, "", "Zwiebel", "zwiebel", 150),
      buy(100, "ml", "Sahne", "sahne", 100),
      buy(4, "Scheiben", "Toast", "toast", 160),
      buy(4, "Scheiben", "Cheddar", "cheddar", 80),
      buy(20, "g", "Butter", "butter", 20),
    ],
    steps: [
      "Zwiebel anschwitzen, Passata zugeben und 15 Minuten köcheln.",
      "Sahne einrühren und abschmecken.",
      "Toast mit Cheddar belegen und in Butter goldbraun braten.",
    ],
  },
  {
    id: "aglio-olio",
    title: "Spaghetti Aglio e Olio",
    shortTitle: "Aglio e Olio",
    minutes: 15,
    servings: 2,
    diet: ["vegetarisch", "vegan"],
    kind: "pasta",
    source: TELLER_SOURCE,
    ingredients: [
      buy(250, "g", "Spaghetti", "spaghetti", 250),
      buy(4, "Zehen", "Knoblauch", "knoblauch", 0.4),
      buy(0.5, "Bund", "Petersilie", "petersilie", 0.5),
      pantry(5, "EL", "Olivenöl"),
      pantry(1, "TL", "Chiliflocken"),
    ],
    steps: [
      "Spaghetti al dente kochen.",
      "Knoblauch in Scheiben in Olivenöl mit Chili sanft goldgelb braten.",
      "Pasta mit etwas Kochwasser und Petersilie im Öl schwenken.",
    ],
  },

  {
    id: "feta-pasta",
    title: "Feta-Pasta aus dem Ofen",
    shortTitle: "Feta-Pasta",
    minutes: 30,
    servings: 2,
    diet: ["vegetarisch"],
    kind: "pasta",
    source: TELLER_SOURCE,
    ingredients: [
      buy(250, "g", "Penne", "penne", 250),
      buy(400, "g", "Cherrytomaten", "tomaten", 400),
      buy(200, "g", "Feta", "feta", 200),
      buy(3, "Zehen", "Knoblauch", "knoblauch", 0.3),
      pantry(4, "EL", "Olivenöl"),
      pantry(null, "", "Salz, Pfeffer, Oregano"),
    ],
    steps: [
      "Tomaten mit Öl, Knoblauch und Gewürzen in eine Auflaufform geben, Feta in die Mitte.",
      "Bei 200 °C 30 Minuten backen.",
      "Penne kochen, Feta und Tomaten zerdrücken und alles vermengen.",
    ],
  },
  {
    id: "smash-burger-tacos",
    title: "Smash-Burger-Tacos",
    shortTitle: "Smash-Tacos",
    minutes: 20,
    servings: 2,
    diet: [],
    kind: "wrap",
    source: TELLER_SOURCE,
    ingredients: [
      buy(400, "g", "Rinderhack", "hack", 400),
      buy(8, "", "Weizentortillas", "tortillas", 8),
      buy(150, "g", "Cheddar", "cheddar", 150),
      buy(0.5, "", "Eisbergsalat", "eisberg", 0.5),
      buy(0.5, "", "Zwiebel", "zwiebel", 75),
      pantry(null, "", "Senf, Ketchup, Salz"),
    ],
    steps: [
      "Hack dünn auf die Tortillas streichen, salzen.",
      "Mit der Fleischseite nach unten in einer heißen Pfanne 2 Minuten braten.",
      "Wenden, Cheddar auflegen und schmelzen lassen.",
      "Mit Salat, Zwiebel und Sauce füllen.",
    ],
  },
  {
    id: "gnocchi-blech",
    title: "Gnocchi-Gemüse-Blech",
    shortTitle: "Gnocchi-Blech",
    minutes: 25,
    servings: 2,
    diet: ["vegetarisch", "vegan"],
    kind: "ofen",
    source: TELLER_SOURCE,
    ingredients: [
      buy(500, "g", "Gnocchi", "gnocchi", 500),
      buy(250, "g", "Paprika", "paprika", 250),
      buy(1, "", "Zucchini", "zucchini", 1),
      buy(200, "g", "Cherrytomaten", "tomaten", 200),
      buy(1, "", "rote Zwiebel", "zwiebel", 150),
      pantry(3, "EL", "Olivenöl"),
    ],
    steps: [
      "Gemüse klein schneiden und mit Gnocchi und Öl auf einem Blech mischen.",
      "Bei 220 °C 20 Minuten rösten, einmal wenden.",
    ],
  },
  {
    id: "kokos-curry",
    title: "Cremiges Kokos-Curry",
    shortTitle: "Kokos-Curry",
    minutes: 35,
    servings: 2,
    diet: ["vegetarisch", "vegan"],
    kind: "curry",
    source: TELLER_SOURCE,
    ingredients: [
      buy(400, "ml", "Kokosmilch", "kokosmilch", 400),
      buy(2, "EL", "Rote Currypaste", "currypaste", 40),
      buy(1, "Dose", "Kichererbsen", "kichererbsen", 400),
      buy(1, "", "Brokkoli", "brokkoli", 1),
      buy(2, "", "Karotten", "karotten", 160),
      buy(150, "g", "Basmatireis", "basmati", 150),
    ],
    steps: [
      "Currypaste anrösten, Kokosmilch zugeben.",
      "Karotten und Brokkoli 10 Minuten darin garen, Kichererbsen zugeben.",
      "Mit Reis servieren.",
    ],
  },
  {
    id: "marry-me-chicken",
    title: "Marry-Me-Chicken-Pasta",
    shortTitle: "Marry-Me-Chicken",
    minutes: 30,
    servings: 2,
    diet: [],
    kind: "pasta",
    source: TELLER_SOURCE,
    ingredients: [
      buy(400, "g", "Hähnchenbrust", "haehnchen", 400),
      buy(200, "ml", "Sahne", "sahne", 200),
      buy(40, "g", "Grana Padano", "parmesan", 40),
      buy(100, "g", "Babyspinat", "spinat", 100),
      buy(250, "g", "Spaghetti", "spaghetti", 250),
      pantry(1, "TL", "Paprikapulver"),
    ],
    steps: [
      "Hähnchen braten und herausnehmen.",
      "Sahne und Käse in der Pfanne einkochen, Spinat zugeben.",
      "Hähnchen und Pasta in der Sauce schwenken.",
    ],
  },
  {
    id: "reispapier-dumplings",
    title: "Knusprige Reispapier-Dumplings",
    shortTitle: "Reispapier-Dumplings",
    minutes: 30,
    servings: 2,
    diet: ["vegetarisch", "vegan"],
    kind: "asiatisch",
    source: TELLER_SOURCE,
    ingredients: [
      buy(12, "Blatt", "Reispapier", "reispapier", 100),
      buy(2, "", "Karotten", "karotten", 160),
      buy(100, "g", "Babyspinat", "spinat", 100),
      buy(0.5, "Bund", "Frühlingszwiebeln", "fruehlingszwiebeln", 0.5),
      pantry(3, "EL", "Sojasauce"),
    ],
    steps: [
      "Gemüse fein schneiden und mit Sojasauce kurz anbraten.",
      "Reispapier einweichen, je doppelt legen, füllen und falten.",
      "In wenig Öl von beiden Seiten knusprig braten.",
    ],
  },
];

/** Kompakt notiertes Rezept → planbares Rezept (gleicher Parser wie beim Import). */
export function recipeFromDef(def: RecipeDef): Recipe {
  const ingredients = def.ingredients.map((line) => {
    const ingredient = normalizeIngredient(parseIngredient(line), CATALOG_BY_ID);
    // Selbst geschrieben: Originalzeile und Zuordnungs-Sicherheit braucht es hier nicht
    delete ingredient.raw;
    delete ingredient.matchConfidence;
    return ingredient;
  });
  return {
    id: def.id,
    title: def.title,
    shortTitle: def.shortTitle,
    minutes: def.minutes,
    servings: 2,
    diet: inferDiet(ingredients),
    kind: def.kind,
    source: TELLER_SOURCE,
    ingredients,
    steps: def.steps,
  };
}

export const RECIPES: Recipe[] = [...BASE_RECIPES, ...TELLER_RECIPES.map(recipeFromDef)];

export const RECIPE_BY_ID: ReadonlyMap<string, Recipe> = new Map(RECIPES.map((r) => [r.id, r]));

export { DEFAULT_PLAN } from "./default-plan";
