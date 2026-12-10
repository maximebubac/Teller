import type { Recipe } from "@/lib/core/types";

/**
 * Bauplan für die gezeichnete Teller-Illustration eines Rezepts (components/recipe-art.tsx).
 * Abgeleitet aus den Zutaten: Was liegt drauf, in welcher Farbe, in welcher Form?
 * Rein funktional und deterministisch – gleiche Zutaten ergeben immer dasselbe Bild.
 */

export type ArtLayout = "teller" | "bowl" | "pasta" | "schale" | "flach";
export type ProteinShape = "scheiben" | "filet" | "stuecke" | "ei" | "wurst" | "garnelen";

export interface ArtSpec {
  layout: ArtLayout;
  /** Sättigungsbeilage (Reis, Nudeln, Kartoffeln …): Produkt-ID bestimmt die Form */
  carb: { id: string; color: string } | null;
  /** Sauce */
  sauce: string | null;
  /** Grundfarbe in der Schale (Curry, Suppe, Eintopf, Risotto) */
  base: string | null;
  protein: { color: string; shape: ProteinShape } | null;
  /** Gemüse- und Toppingfarben, wichtigste zuerst (höchstens 4) */
  veg: string[];
  /** Kräuter-Grün zum Bestreuen */
  herbs: boolean;
  /** Startwert für die Anordnung */
  seed: number;
}

const PROTEIN: Record<string, { color: string; shape: ProteinShape }> = {
  rinderhuefte: { color: "#8a4632", shape: "scheiben" },
  schweinefilet: { color: "#c98a5c", shape: "scheiben" },
  schnitzel: { color: "#d29a4c", shape: "filet" },
  haehnchen: { color: "#dba66a", shape: "scheiben" },
  putenbrust: { color: "#ddb07a", shape: "stuecke" },
  haehnchenschenkel: { color: "#b8703a", shape: "filet" },
  hack: { color: "#7d4430", shape: "stuecke" },
  gulasch: { color: "#6e3324", shape: "stuecke" },
  bratwurst: { color: "#a65d34", shape: "wurst" },
  lachs: { color: "#f08a5d", shape: "filet" },
  kabeljau: { color: "#efe6d2", shape: "filet" },
  thunfisch: { color: "#c9a08c", shape: "stuecke" },
  garnelen: { color: "#f4885f", shape: "garnelen" },
  tofu: { color: "#eadbb8", shape: "stuecke" },
  halloumi: { color: "#e6c98c", shape: "scheiben" },
  eier: { color: "#f6c945", shape: "ei" },
  chorizo: { color: "#c0503a", shape: "stuecke" },
  speck: { color: "#c76a4f", shape: "stuecke" },
  schinken: { color: "#e39a95", shape: "stuecke" },
  feta: { color: "#f3efe6", shape: "stuecke" },
  burrata: { color: "#faf6ee", shape: "ei" },
  mozzarella: { color: "#faf6ee", shape: "stuecke" },
};

const CARB: Record<string, string> = {
  spaghetti: "#e9c97c",
  penne: "#e9c97c",
  tortelloni: "#ecc983",
  lasagne: "#e7c27a",
  "mie-nudeln": "#e8c25e",
  gnocchi: "#eccf8e",
  basmati: "#f2ede0",
  risotto: "#efe7d2",
  couscous: "#e6c983",
  kartoffeln: "#e4b968",
  suesskartoffel: "#e98b3a",
  baguette: "#d6a05a",
  burgerbroetchen: "#d39a52",
  toast: "#dcae6a",
  tortillas: "#e6c995",
  pizzateig: "#ddb06c",
  reispapier: "#efe9dc",
};

const SAUCE: Record<string, string> = {
  passata: "#b8392b",
  "tomaten-dose": "#b43b2c",
  sahne: "#efe5cf",
  "creme-fraiche": "#f1e8d6",
  milch: "#f0e8d8",
  kokosmilch: "#e7b04a",
  currypaste: "#d9822b",
  pesto: "#6f9a3e",
  teriyaki: "#5b2f1d",
  joghurt: "#f5f1ea",
  quark: "#f5f1ea",
  frischkaese: "#f4efe5",
  linsen: "#c8692f",
};

const VEG: Record<string, string> = {
  spinat: "#3f7d3a",
  rucola: "#4f8a3a",
  brokkoli: "#3e8a45",
  zucchini: "#6fa25a",
  gurke: "#8cbf6a",
  erbsen: "#78b84a",
  avocado: "#a8c76a",
  lauch: "#a9cf7c",
  fruehlingszwiebeln: "#7fbf5a",
  spitzkohl: "#b9d58c",
  eisberg: "#b7d98e",
  tomaten: "#d9483b",
  paprika: "#d94d32",
  karotten: "#ec8a2f",
  kuerbis: "#e98a2c",
  aubergine: "#5e3b6e",
  champignons: "#b49a7c",
  blumenkohl: "#ece4cf",
  mais: "#f2c94c",
  kichererbsen: "#d8b26e",
  kidney: "#7a2e2e",
  "weisse-bohnen": "#eee5d0",
  limetten: "#a6cc4a",
  zitronen: "#f4d03f",
  oliven: "#3d3a2a",
  cheddar: "#f2a93b",
  reibekaese: "#f3cf6b",
  parmesan: "#f4e6b8",
};

const HERBS = new Set(["petersilie", "basilikum", "fruehlingszwiebeln", "rucola"]);

const BOWL_KINDS = new Set(["curry", "suppe", "eintopf", "risotto"]);
const DARK_MEAT = new Set(["gulasch", "hack", "rinderhuefte", "bratwurst"]);
const FLAT_KINDS = new Set(["pizza"]);

/** Mischt zwei Hex-Farben (t = Anteil von b) */
export function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}

function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Zutaten nach Menge sortiert (was viel vorkommt, prägt das Bild) */
function byAmount(recipe: Recipe): string[] {
  return recipe.ingredients
    .filter((i) => i.productId && !i.pantry)
    .map((i) => ({ id: i.productId!, qty: i.baseQty }))
    .sort((a, b) => b.qty - a.qty)
    .map((i) => i.id);
}

export function artSpecFor(recipe: Recipe): ArtSpec {
  const ids = byAmount(recipe);
  const proteinId = ids.find((id) => PROTEIN[id] && !["feta", "mozzarella", "speck"].includes(id)) ??
    ids.find((id) => PROTEIN[id]);
  const carbId = ids.find((id) => CARB[id]);
  const sauceId = ids.find((id) => SAUCE[id]);
  const pasta = carbId !== undefined && ["spaghetti", "penne", "tortelloni", "mie-nudeln", "gnocchi"].includes(carbId);
  const layout: ArtLayout = FLAT_KINDS.has(recipe.kind) || carbId === "pizzateig"
    ? "flach"
    : BOWL_KINDS.has(recipe.kind)
      ? "schale"
      : pasta || recipe.kind === "pasta"
        ? "pasta"
        : recipe.kind === "bowl"
          ? "bowl"
          : "teller";

  const veg = [...new Set(ids.filter((id) => VEG[id] && id !== proteinId).map((id) => VEG[id]))].slice(0, 4);
  // Käse, der nicht Hauptzutat ist, wird zum Topping
  for (const id of ids) {
    if (id !== proteinId && (id === "feta" || id === "mozzarella") && veg.length < 4) veg.push(PROTEIN[id].color);
  }

  const sauce = sauceId ? SAUCE[sauceId] : null;
  const mainVeg = ids.find((id) => VEG[id] && !["zitronen", "limetten", "parmesan", "reibekaese", "cheddar"].includes(id));
  let base: string | null = null;
  if (layout === "schale") {
    if (carbId === "risotto") base = mainVeg ? mix(CARB.risotto, VEG[mainVeg], 0.45) : CARB.risotto;
    else if (proteinId && DARK_MEAT.has(proteinId) && sauceId !== "passata" && sauceId !== "tomaten-dose")
      base = mix(PROTEIN[proteinId].color, "#4a2015", 0.3);
    else if (recipe.kind === "suppe" && mainVeg) base = sauce ? mix(VEG[mainVeg], sauce, 0.35) : VEG[mainVeg];
    else base = sauce ?? (mainVeg ? VEG[mainVeg] : "#c8692f");
  }

  return {
    layout,
    base,
    carb: carbId ? { id: carbId, color: CARB[carbId] } : null,
    sauce,
    protein: proteinId ? PROTEIN[proteinId] : null,
    veg,
    herbs: ids.some((id) => HERBS.has(id)),
    seed: hash(recipe.id),
  };
}
