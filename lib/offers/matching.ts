import type { AisleId, CatalogProduct } from "@/lib/core/types";
import { matchIngredient, MATCH_THRESHOLD, normalizeName } from "@/lib/recipes/normalize";
import type { ProductLookup } from "@/lib/recipes/normalize";
import { baseQuantity, NON_FOOD, type MatchedOffer, type MatchStatus, type Offer } from "./types";

/**
 * Angebot ↔ Katalogprodukt mit Konfidenz 0…1.
 *
 * Grundlage ist dieselbe Synonym-Wissensbasis wie beim Rezept-Import. Prospekt-Zusätze
 * (Marke, Herkunft, Handelsklasse, Mengen) werden vorher entfernt; danach korrigieren
 * Kategorie, Einheit und Wortstellung im Kompositum („Lachs-Frischkäse“ ist kein Lachs).
 * Unter `MATCH_THRESHOLD` (0,7) wird nur vorgeschlagen, nicht automatisch eingeplant.
 */

export const SUGGEST_THRESHOLD = 0.45;

export interface OfferMatch {
  productId: string | null;
  confidence: number;
  status: Extract<MatchStatus, "auto" | "vorschlag" | "keins">;
  /** Kurzbegründung für Tests und Fehlersuche */
  reason: string;
}

const NOISE = [
  /\b\d+(?:[.,]\d+)?\s*(?:%|g|kg|ml|l|cl|stück|stk\.?|st\.)(?=\s|$|,)/gi,
  /\b(?:no\.?|nr\.?)\s*\d+\b/gi,
  /\b(?:aus|von)\s+(?:spanien|italien|deutschland|der region|holland|den niederlanden|griechenland|marokko|peru|ägypten)\b/gi,
  /\bklasse\s+(?:i{1,2}|1|2)\b/gi,
  /\bg\.\s?u\.?|\bg\.\s?g\.\s?a\.?/gi,
  /\b(?:bio|frisch|frische[nrs]?|deutsche[nrs]?|classic|klassik|premium|original|gewaschen|tiefgefroren|tk|je|ca\.?|lose|gelb|rot\/gelb\/grün|im netz|in der schale)\b/gi,
];

/** „Hähnchen-Brustfilets, frisch 1 kg“ → „hähnchen-brustfilets“ */
export function cleanOfferName(name: string, brand?: string): string {
  let text = name;
  if (brand) text = text.replace(new RegExp(brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), " ");
  for (const re of NOISE) text = text.replace(re, " ");
  return normalizeName(text.replace(/[,;:]+/g, " "));
}

/** Gänge, die zu einem Wissensbasis-Eintrag passen (grob) */
const CATEGORY_AISLES: Record<string, AisleId[]> = {
  gemuese: ["obst-gemuese", "tiefkuehl", "konserven"],
  obst: ["obst-gemuese", "tiefkuehl"],
  kraeuter: ["obst-gemuese", "saucen-gewuerze", "tiefkuehl"],
  fleisch: ["fleisch-fisch", "kuehlregal", "tiefkuehl"],
  fisch: ["fleisch-fisch", "kuehlregal", "tiefkuehl"],
  milch: ["kuehlregal"],
  ei: ["kuehlregal"],
  getreide: ["trockenware", "brot", "kuehlregal"],
  huelsenfruechte: ["trockenware", "konserven"],
  konserve: ["konserven", "trockenware"],
  sauce: ["saucen-gewuerze", "konserven"],
};

interface Candidate {
  productId: string;
  confidence: number;
  category: string;
  /** Treffer ist nur Bestimmungswort („Lachs-Frischkäse“), nicht das Produkt selbst */
  modifier: boolean;
  how: string;
}

/** Wörter, die nur die Form beschreiben – „Cheddar-Scheiben“ bleibt Cheddar */
const FORM_WORDS = new Set([
  "scheiben", "scheibe", "würfel", "streifen", "stücke", "stückchen", "filet", "filets", "hälften",
  "mix", "sticks", "blätter", "röschen", "schnitzel", "geschnetzeltes", "brustfilet", "brustfilets",
]);
/** Präpositionen, nach denen nur noch Herkunft oder Zubereitung folgt */
const TAIL = /\s(?:nach|mit|in|im|vom|von|aus|auf|di|de|al|alla|à)\s/;
const PREPARED = /(?:öl|sauce|soße|marinade|lake|dressing|creme|kräutern|aufstrich)\b/;

function isHead(alias: string, phrase: string): boolean {
  const tokens = phrase.split(/\s+/);
  for (let t = 0; t < tokens.length; t++) {
    const parts = tokens[t].split("-");
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const at = part.indexOf(alias);
      if (at < 0) continue;
      const rest = part.slice(at + alias.length);
      const tailParts = parts.slice(i + 1);
      // Rest im selben Wort: Plural-Endung oder Formwort („cheddarscheiben“)
      const restOk = rest.length <= 3 || FORM_WORDS.has(rest);
      const tailOk = tailParts.every((p) => FORM_WORDS.has(p));
      if (restOk && tailOk) return true;
    }
  }
  return false;
}

function candidates(cleaned: string, products: ProductLookup): Candidate[] {
  const out: Candidate[] = [];
  const add = (text: string, how: string, factor = 1) => {
    const m = matchIngredient(text);
    if (!m?.info.productId || !products.has(m.info.productId)) return;
    const aliases = m.info.aliases.map(normalizeName).filter((a) => !a.includes(" "));
    const multi = m.info.aliases.map(normalizeName).filter((a) => a.includes(" "));
    const head =
      m.method === "exakt" ||
      multi.some((a) => text === a || text.endsWith(` ${a}`)) ||
      aliases.some((a) => isHead(a, text));
    out.push({
      productId: m.info.productId,
      confidence: m.confidence * factor,
      category: m.info.category,
      modifier: !head && m.method !== "ähnlich",
      how: `${how}:${m.method}`,
    });
  };
  add(cleaned, "ganz");
  // „hähnchen-brustfilets“ → „hähnchenbrustfilets“
  if (cleaned.includes("-")) add(cleaned.replace(/-/g, ""), "zusammen");
  const words = cleaned.split(/\s+/).filter((w) => w.length >= 3);
  if (words.length > 1) words.forEach((word, i) => add(word, `wort${i}`, i === words.length - 1 ? 0.95 : 0.9));
  return out;
}

export function matchOffer(offer: Pick<Offer, "name" | "brand" | "category" | "quantity" | "unit">, products: ProductLookup): OfferMatch {
  if (NON_FOOD.has(offer.category)) return { productId: null, confidence: 0, status: "keins", reason: "Non-Food" };
  const cleaned = cleanOfferName(offer.name, offer.brand);
  if (!cleaned) return { productId: null, confidence: 0, status: "keins", reason: "leer" };
  // „Feta-Würfel in Kräuteröl“ → Kern „feta-würfel“, Zusatz „in kräuteröl“
  const cut = cleaned.search(TAIL);
  const core = cut > 0 ? cleaned.slice(0, cut) : cleaned;
  const prepared = cut > 0 && PREPARED.test(cleaned.slice(cut));

  let best: { productId: string; score: number; reason: string } | null = null;
  for (const c of candidates(core, products)) {
    const product = products.get(c.productId) as CatalogProduct;
    let score = c.confidence;
    const notes = [c.how];
    if (c.modifier) {
      score -= 0.3;
      notes.push("bestimmungswort");
    }
    if (prepared) {
      score -= 0.25;
      notes.push("zubereitet");
    }
    const aisles = CATEGORY_AISLES[c.category];
    if (offer.category !== "sonstiges" && offer.category !== "getraenke") {
      if (offer.category === product.aisle) {
        score += 0.05;
      } else if (aisles && !aisles.includes(offer.category as AisleId)) {
        score -= 0.2;
        notes.push("kategorie");
      }
    } else if (offer.category === "getraenke") {
      score -= 0.4;
      notes.push("getränk");
    }
    const unit = baseQuantity(offer).unit;
    if (unit !== product.pack.unit) {
      const soft = (unit === "g" && product.pack.unit === "ml") || (unit === "ml" && product.pack.unit === "g");
      score -= soft ? 0.05 : 0.1;
      notes.push("einheit");
    }
    score = Math.max(0, Math.min(1, Math.round(score * 100) / 100));
    if (!best || score > best.score) best = { productId: c.productId, score, reason: notes.join(",") };
  }

  if (!best || best.score < SUGGEST_THRESHOLD) {
    return { productId: null, confidence: best?.score ?? 0, status: "keins", reason: best ? `zu unsicher (${best.reason})` : "kein Kandidat" };
  }
  return {
    productId: best.productId,
    confidence: best.score,
    status: best.score >= MATCH_THRESHOLD ? "auto" : "vorschlag",
    reason: best.reason,
  };
}

/** Schlüssel für Nutzerentscheidungen: gleicher Laden + gleicher bereinigter Name → gleiche Entscheidung nächste Woche */
export function overrideKey(offer: Pick<Offer, "store" | "name" | "brand">): string {
  return `${offer.store}|${cleanOfferName(offer.name, offer.brand)}`;
}

/** Nutzerentscheidung: Produkt bestätigt (id) oder abgelehnt (null) */
export type MatchOverrides = ReadonlyMap<string, string | null>;

/** Ordnet validierte Angebote zu; Nutzerentscheidungen haben Vorrang vor dem Algorithmus. */
export function matchOffers(
  offers: readonly Offer[],
  provider: string,
  products: ProductLookup,
  overrides: MatchOverrides = new Map(),
): MatchedOffer[] {
  return offers.map((offer) => {
    const key = overrideKey(offer);
    if (overrides.has(key)) {
      const productId = overrides.get(key)!;
      const known = productId !== null && products.has(productId);
      return {
        ...offer,
        provider,
        productId: known ? productId : null,
        confidence: known ? 1 : 0,
        matchStatus: known ? "bestaetigt" : "abgelehnt",
      };
    }
    const m = matchOffer(offer, products);
    return { ...offer, provider, productId: m.productId, confidence: m.confidence, matchStatus: m.status };
  });
}
