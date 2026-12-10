import type { Diet, Ingredient } from "@/lib/core/types";

const MEAT_FISH =
  /(fleisch|hähnchen|hühnchen|hühner|truthahn|rinder|kalb|schwein|speck|schinken|salami|würstchen|chorizo|bacon|pancetta|guanciale|chicken|beef|pork|gelatine|sardelle|anchovi|thunfisch|lachs|forelle|kabeljau|fisch|garnele|shrimp|krabbe|muschel|tintenfisch|calamari|meeresfrüchte|steak|würst|schnitzel|gulasch|kotelett|frikadell|gyros|kassler)|(?:^|[\s-])(hack|ente|rind|lamm|huhn|pute|wurst|gans)/i;
const ANIMAL =
  /(milch|butter|sahne|käse|quark|joghurt|yoghurt|feta|parmesan|grana padano|pecorino|mozzarella|cheddar|\bei\b|\beier\b|eigelb|eiweiß|honig|schmand|crème|creme fraîche|mascarpone|ricotta|burrata|halloumi|pesto|tortelloni|ghee|mayonnaise|egg)/i;
const PLANT_EXCEPTIONS = /(kokos|hafer|soja|mandel|reis|pflanz|vegan|erdnuss|cashew|tofu|seitan|sellerie|blumenkohl|kohlrabi|aubergine)/i;

/**
 * Leitet die Ernährungsform aus den Zutatennamen ab (Heuristik).
 * Ausdrückliche Angaben der Quelle (schema.org suitableForDiet) haben Vorrang.
 */
export function inferDiet(ingredients: readonly Pick<Ingredient, "name">[], declared: Diet[] = []): Diet[] {
  if (declared.includes("vegan")) return ["vegetarisch", "vegan"];
  const names = ingredients.map((i) => i.name);
  if (names.length === 0) return declared;
  const hasMeat = names.some((n) => MEAT_FISH.test(n) && !PLANT_EXCEPTIONS.test(n));
  if (hasMeat) return [];
  const hasAnimal = names.some((n) => ANIMAL.test(n) && !PLANT_EXCEPTIONS.test(n));
  return hasAnimal ? ["vegetarisch"] : ["vegetarisch", "vegan"];
}

const KINDS: [RegExp, string][] = [
  [/(spaghetti|penne|pasta|nudel|lasagne|tagliatelle|linguine|rigatoni|gnocchi|maccheroni|orzo)/i, "pasta"],
  [/(risotto)/i, "risotto"],
  [/(curry|dal\b|dhal|masala)/i, "curry"],
  [/(suppe|soup|brühe)/i, "suppe"],
  [/(eintopf|chili|gulasch|stew)/i, "eintopf"],
  [/(salat|salad)/i, "salat"],
  [/(bowl)/i, "bowl"],
  [/(pizza|flammkuchen)/i, "pizza"],
  [/(burger|taco|wrap|fajita|burrito|quesadilla|döner)/i, "wrap"],
  [/(auflauf|gratin|blech|ofen|überbacken)/i, "ofen"],
  [/(lachs|fisch|forelle|kabeljau|garnele)/i, "fisch"],
  [/(shakshuka|omelett|rührei|frittata)/i, "eier"],
  [/(pfanne|wok|stir.?fry)/i, "pfanne"],
];

/** Grobe Gerichtsart aus dem Titel – für Abwechslung im Plan. */
export function inferKind(title: string, category = ""): string {
  const text = `${title} ${category}`;
  return KINDS.find(([re]) => re.test(text))?.[1] ?? "sonstiges";
}
