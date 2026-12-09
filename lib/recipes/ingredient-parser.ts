/**
 * Zerlegt eine Zutatenzeile in Menge, Einheit, Name und Zusatz.
 *   „2 EL Olivenöl, extra vergine“ → { amount: 2, unit: "EL", name: "Olivenöl", note: "extra vergine" }
 * Deutsch zuerst, gängige englische Schreibweisen werden mitverstanden.
 * Reines TypeScript, keine Abhängigkeiten.
 */

export interface ParsedIngredient {
  raw: string;
  /** Untere bzw. einzige Menge; null = „nach Geschmack“ / ohne Angabe */
  amount: number | null;
  /** Obere Menge bei Spannen („2–3 Zehen“) */
  amountMax: number | null;
  /** Kanonische Einheit („g“, „EL“, „Zehe“ …) oder "" */
  unit: string;
  /** Zutatenname ohne Menge, Einheit und Zusatz, in Originalschreibweise */
  name: string;
  /** Zusatz wie „extra vergine“, „fein gehackt“ */
  note: string;
}

/** Schreibweise → kanonische Einheit. Schlüssel ohne Punkt, kleingeschrieben. */
const UNIT_ALIASES: Record<string, string> = {
  // Gewicht
  g: "g", gr: "g", gramm: "g", gram: "g", grams: "g",
  kg: "kg", kilo: "kg", kilogramm: "kg",
  mg: "mg",
  oz: "oz", ounce: "oz", ounces: "oz",
  lb: "lb", lbs: "lb", pound: "lb", pounds: "lb", pfund: "lb",
  // Volumen
  ml: "ml", milliliter: "ml",
  cl: "cl", dl: "dl",
  l: "l", liter: "l", litre: "l", liters: "l",
  // Löffel & Co.
  el: "EL", essl: "EL", esslöffel: "EL", eßlöffel: "EL", tbsp: "EL", tablespoon: "EL", tablespoons: "EL",
  tl: "TL", teel: "TL", teelöffel: "TL", tsp: "TL", teaspoon: "TL", teaspoons: "TL",
  msp: "Msp", messerspitze: "Msp", messerspitzen: "Msp",
  prise: "Prise", prisen: "Prise", pinch: "Prise",
  tasse: "Tasse", tassen: "Tasse", cup: "Tasse", cups: "Tasse",
  becher: "Becher",
  // Stückartiges
  stück: "Stück", stk: "Stück", st: "Stück", stücke: "Stück", piece: "Stück", pieces: "Stück",
  dose: "Dose", dosen: "Dose", can: "Dose", cans: "Dose",
  pck: "Päckchen", pkg: "Päckchen", päckchen: "Päckchen", packung: "Packung", packungen: "Packung", pack: "Packung",
  bund: "Bund", bunch: "Bund",
  zehe: "Zehe", zehen: "Zehe", clove: "Zehe", cloves: "Zehe",
  scheibe: "Scheibe", scheiben: "Scheibe", slice: "Scheibe", slices: "Scheibe",
  zweig: "Zweig", zweige: "Zweig", sprig: "Zweig", sprigs: "Zweig",
  blatt: "Blatt", blätter: "Blatt",
  glas: "Glas", gläser: "Glas", jar: "Glas",
  flasche: "Flasche", flaschen: "Flasche",
  handvoll: "Handvoll", handful: "Handvoll",
  würfel: "Würfel",
  stange: "Stange", stangen: "Stange", stiel: "Stange", stiele: "Stange",
  knolle: "Knolle", knollen: "Knolle",
  kopf: "Kopf", köpfe: "Kopf",
  tropfen: "Tropfen", spritzer: "Spritzer", schuss: "Schuss",
};

const UNICODE_FRACTIONS: Record<string, number> = {
  "½": 0.5, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 0.25, "¾": 0.75,
  "⅕": 0.2, "⅖": 0.4, "⅗": 0.6, "⅘": 0.8, "⅙": 1 / 6, "⅚": 5 / 6, "⅛": 0.125, "⅜": 0.375, "⅝": 0.625, "⅞": 0.875,
};

const NUMBER_WORDS: Record<string, number> = {
  ein: 1, eine: 1, einen: 1, einem: 1, einer: 1, eins: 1, a: 1, an: 1, one: 1,
  zwei: 2, two: 2, drei: 3, three: 3, vier: 4, four: 4, fünf: 5, five: 5, sechs: 6, six: 6,
  sieben: 7, acht: 8, neun: 9, zehn: 10, zwölf: 12, dutzend: 12,
  halb: 0.5, halbe: 0.5, halben: 0.5, halber: 0.5, halbes: 0.5, half: 0.5,
};

/** Vage Mengen am Zeilenanfang („etwas Petersilie“) – werden zum Zusatz */
const VAGUE_LEAD = /^(etwas|evtl\.?|eventuell|optional|einige|wenig|reichlich|some|a little)\s+/i;

const NUM = String.raw`\d+(?:[.,]\d+)?`;
const FRAC = String.raw`\d+\s*\/\s*\d+`;
const UNI = `[${Object.keys(UNICODE_FRACTIONS).join("")}]`;
/** Eine Mengenangabe: „1 1/2“, „1½“, „1/2“, „½“, „1,5“ */
const QTY = String.raw`(?:\d+\s+${FRAC}|\d+\s*${UNI}|${FRAC}|${UNI}|${NUM})`;
const QTY_START = new RegExp(String.raw`^(${QTY})(?:\s*(?:-|–|—|bis|to)\s*(${QTY}))?`, "i");

function parseQty(text: string): number {
  const t = text.replace(/\s+/g, " ").trim();
  const mixedFrac = t.match(/^(\d+) (\d+)\s*\/\s*(\d+)$/);
  if (mixedFrac) return Number(mixedFrac[1]) + Number(mixedFrac[2]) / Number(mixedFrac[3]);
  const frac = t.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  const uni = t.match(new RegExp(`^(\\d*)\\s*(${UNI})$`));
  if (uni) return (uni[1] ? Number(uni[1]) : 0) + UNICODE_FRACTIONS[uni[2]];
  return Number(t.replace(",", "."));
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/** Entfernt Aufzählungszeichen, doppelte Leerzeichen und HTML-Reste. */
function clean(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/ | | /g, " ")
    .replace(/^[\s•·\-–*▢□☐]+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Trennt Zusätze in Klammern oder nach dem ersten Komma ab. */
function splitNote(rest: string): { name: string; note: string } {
  const notes: string[] = [];
  let name = rest.replace(/\(([^)]*)\)/g, (_, inner: string) => {
    if (inner.trim()) notes.push(inner.trim());
    return " ";
  });
  const comma = name.indexOf(",");
  if (comma > 0) {
    notes.unshift(name.slice(comma + 1).trim());
    name = name.slice(0, comma);
  }
  // „Salz und Pfeffer zum Abschmecken“ → Zusatz
  name = name.replace(/\s+(zum|zur|für (den|die|das))\s+.+$/i, (m) => {
    notes.push(m.trim());
    return "";
  });
  return { name: name.replace(/\s+/g, " ").trim(), note: notes.filter(Boolean).join(", ") };
}

export function parseIngredient(raw: string): ParsedIngredient {
  let text = clean(raw);
  let amount: number | null = null;
  let amountMax: number | null = null;
  let unit = "";

  // „ca. 200 g“, „etwa 2“
  text = text.replace(/^(ca\.?|circa|etwa|ungefähr|about|approx\.?)\s+/i, "");

  const qty = text.match(QTY_START);
  if (qty) {
    amount = round(parseQty(qty[1]));
    amountMax = qty[2] ? round(parseQty(qty[2])) : null;
    text = text.slice(qty[0].length).trim();
  } else {
    const word = text.match(/^([a-zäöüß]+)\s+/i);
    const value = word ? NUMBER_WORDS[word[1].toLowerCase()] : undefined;
    // „Eine Prise Salz“, „zwei Zwiebeln“ – „Ei“ allein ist keine Mengenangabe
    if (value !== undefined) {
      amount = value;
      text = text.slice(word![0].length).trim();
    }
  }

  // Direkt anhängende Einheit: „200g“ wurde oben schon getrennt; hier „g Mehl“ oder „EL. Öl“
  const unitMatch = text.match(/^([a-zäöüß]+)\.?(?=\s|$)/i);
  if (unitMatch) {
    const canonical = UNIT_ALIASES[unitMatch[1].toLowerCase()];
    // Einheit nur übernehmen, wenn danach noch ein Name folgt („1 Bund“ allein bleibt Name)
    const after = text.slice(unitMatch[0].length).trim();
    if (canonical && after) {
      unit = canonical;
      text = after.replace(/^(of|von)\s+/i, "");
    }
  }

  // „1 große Dose Tomaten“ → Größenwort vor Einheit
  if (!unit) {
    const sized = text.match(/^(große[nrs]?|kleine[nrs]?|mittelgroße[nrs]?|large|small|medium)\s+([a-zäöüß]+)\.?\s+(.+)$/i);
    const canonical = sized ? UNIT_ALIASES[sized[2].toLowerCase()] : undefined;
    if (sized && canonical) {
      unit = canonical;
      text = `${sized[3]} (${sized[1]})`;
    }
  }

  // „Saft einer Limette“, „Abrieb von 1 Zitrone“, „Saft und Abrieb einer Bio-Orange“
  let partNote = "";
  if (amount === null && !unit) {
    const part = text.match(
      /^((?:saft|abrieb|schale)(?:\s+und\s+(?:saft|abrieb|schale))?)\s+(?:von\s+)?(einer\s+halben|einer|eines|einem|½|1\/2|1|zwei|2)\s+(.+)$/i,
    );
    if (part) {
      partNote = part[1].replace(/^./, (c) => c.toUpperCase());
      const count = part[2].toLowerCase();
      amount = count === "zwei" || count === "2" ? 2 : /½|1\/2|halben/.test(count) ? 0.5 : 1;
      text = part[3];
    }
  }

  let vague = "";
  if (amount === null) {
    const lead = text.match(VAGUE_LEAD);
    if (lead) {
      vague = lead[1];
      text = text.slice(lead[0].length);
    }
  }

  const { name, note } = splitNote(text);
  const fullNote = [partNote, vague, note].filter(Boolean).join(", ");
  return { raw: raw.trim(), amount, amountMax, unit, name: name || clean(raw), note: fullNote };
}
