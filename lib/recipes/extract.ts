import { parse, type HTMLElement } from "node-html-parser";
import { z } from "zod";
import type { Diet } from "@/lib/core/types";

/**
 * Liest ein Rezept aus einer HTML-Seite:
 *   1. schema.org/Recipe als JSON-LD (fast alle Rezeptseiten)
 *   2. Fallback: schema.org-Microdata
 *   3. Fallback: OpenGraph (nur Titel/Bild – Rezept wird „unvollständig“)
 * Das Ergebnis wird mit Zod geprüft, bevor es weiterverarbeitet wird.
 */

export const ExtractedRecipeSchema = z.object({
  title: z.string().trim().min(1).max(200),
  imageUrl: z.url({ protocol: /^https?$/ }).max(2000).optional(),
  servings: z.number().positive().max(100).optional(),
  minutes: z.number().int().positive().max(24 * 60 * 3).optional(),
  ingredients: z.array(z.string().trim().min(1).max(300)).max(120),
  steps: z.array(z.string().trim().min(1).max(4000)).max(80),
  author: z.string().trim().max(200).optional(),
  siteName: z.string().trim().min(1).max(200),
  category: z.string().trim().max(200).optional(),
  declaredDiet: z.array(z.enum(["vegetarisch", "vegan"])),
  method: z.enum(["json-ld", "microdata", "opengraph"]),
});
export type ExtractedRecipe = z.infer<typeof ExtractedRecipeSchema>;

// ---------------------------------------------------------------- Text-Helfer

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…",
  frac12: "½", frac14: "¼", frac34: "¾", auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü",
  szlig: "ß", deg: "°", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", bdquo: "„", eacute: "é", egrave: "è",
  agrave: "à", aacute: "á", ccedil: "ç", times: "×", middot: "·", bull: "•", shy: "", thinsp: " ", euro: "€",
};

export function decodeEntities(input: string): string {
  let text = input;
  for (let pass = 0; pass < 2 && /&(#\d+|#x[\da-f]+|[a-z]+\d*);/i.test(text); pass++) {
    text = text.replace(/&(#\d+|#x[\da-f]+|[a-z]+\d*);/gi, (m, code: string) => {
      if (code[0] === "#") {
        const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
      }
      return NAMED_ENTITIES[code] ?? m;
    });
  }
  return text;
}

/** HTML → reiner Text; Absätze und Listenpunkte werden zu Zeilenumbrüchen. */
function htmlToText(input: string): string {
  return decodeEntities(
    input
      .replace(/<\s*br\s*\/?>/gi, "\n")
      .replace(/<\/\s*(p|li|div|h\d)\s*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .trim();
}

function oneLine(input: string): string {
  return htmlToText(input).replace(/\s*\n\s*/g, " ").trim();
}

// ---------------------------------------------------------------- Feld-Normalisierer (unknown → Wert)

const Textish = z.union([z.string(), z.number()]);
const Named = z.object({ name: Textish.optional(), "@value": Textish.optional(), text: Textish.optional() }).loose();

function asText(value: unknown): string | undefined {
  if (Array.isArray(value)) return value.map(asText).find(Boolean);
  const t = Textish.safeParse(value);
  if (t.success) return oneLine(String(t.data)) || undefined;
  const n = Named.safeParse(value);
  if (n.success) return asText(n.data.name ?? n.data["@value"] ?? n.data.text);
  return undefined;
}

function absoluteUrl(value: string | undefined, base: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(decodeEntities(value.trim()), base);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

const ImageObject = z.object({ url: z.string().optional(), contentUrl: z.string().optional() }).loose();

function asImage(value: unknown, base: string): string | undefined {
  if (Array.isArray(value)) {
    for (const v of value) {
      const url = asImage(v, base);
      if (url) return url;
    }
    return undefined;
  }
  if (typeof value === "string") return absoluteUrl(value, base);
  const obj = ImageObject.safeParse(value);
  return obj.success ? absoluteUrl(obj.data.url ?? obj.data.contentUrl, base) : undefined;
}

/** „4 Portionen“, ["4", "4 Stück"], 4, „2-3 Personen“ → 4 bzw. 2 */
export function parseYield(value: unknown): number | undefined {
  const values = Array.isArray(value) ? value : [value];
  for (const v of values) {
    if (typeof v === "number" && v > 0) return v;
    if (typeof v === "string") {
      const m = decodeEntities(v).match(/(\d+(?:[.,]\d+)?)/);
      if (m) {
        const n = Number(m[1].replace(",", "."));
        if (n > 0) return n;
      }
    }
  }
  return undefined;
}

/** ISO-8601-Dauer („PT1H30M“, „P0DT0H45M“) → Minuten; Fallback „30 Minuten“. */
export function parseDuration(value: unknown): number | undefined {
  const text = asText(value);
  if (!text) return undefined;
  const iso = text.match(/^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i);
  if (iso) {
    const [, d, h, m, s] = iso.map((x) => (x ? Number(x) : 0));
    const minutes = Math.round(d * 1440 + h * 60 + m + s / 60);
    return minutes > 0 ? minutes : undefined;
  }
  const hours = text.match(/(\d+(?:[.,]\d+)?)\s*(std|stunde|h\b|hour)/i);
  const mins = text.match(/(\d+)\s*(min|minute)/i);
  const total = (hours ? Number(hours[1].replace(",", ".")) * 60 : 0) + (mins ? Number(mins[1]) : 0);
  return total > 0 ? Math.round(total) : undefined;
}

function splitLines(text: string): string[] {
  return text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
}

function cleanStep(step: string): string {
  return step.replace(/^(schritt\s*\d+\s*[:.)-]?|step\s*\d+\s*[:.)-]?|\d+\s*[.)]\s+)/i, "").trim();
}

/** Akzeptiert Text, Text-Arrays, HowToStep, HowToSection und ItemList. */
function asSteps(value: unknown, depth = 0): string[] {
  if (depth > 5 || value == null) return [];
  if (typeof value === "string") return splitLines(htmlToText(value)).map(cleanStep).filter(Boolean);
  if (Array.isArray(value)) return value.flatMap((v) => asSteps(v, depth + 1));
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (obj.itemListElement) return asSteps(obj.itemListElement, depth + 1);
    const text = obj.text ?? obj.name ?? obj.description;
    if (typeof text === "string") return asSteps(text, depth + 1);
  }
  return [];
}

function asIngredients(value: unknown): string[] {
  if (typeof value === "string") return splitLines(htmlToText(value));
  if (Array.isArray(value)) return value.flatMap((v) => (typeof v === "string" ? splitLines(htmlToText(v)) : asText(v) ?? []));
  return [];
}

function asDiet(...values: unknown[]): Diet[] {
  const text = values
    .flatMap((v) => (Array.isArray(v) ? v : [v]))
    .map((v) => (typeof v === "string" ? v : ""))
    .join(" ")
    .toLowerCase();
  if (/vegandiet|\bvegan\b/.test(text)) return ["vegetarisch", "vegan"];
  if (/vegetariandiet|vegetarisch|vegetarian/.test(text)) return ["vegetarisch"];
  return [];
}

function dedupe(items: string[]): string[] {
  return [...new Set(items)];
}

// ---------------------------------------------------------------- JSON-LD

/** Robustes JSON.parse: verkraftet rohe Zeilenumbrüche, Kommentare und Kommas am Ende. */
export function parseJsonLoose(raw: string): unknown {
  const trimmed = raw.trim().replace(/^<!--|-->$/g, "").replace(/^\s*\/\/\s*<!\[CDATA\[|\/\/\s*\]\]>\s*$/g, "");
  try {
    return JSON.parse(trimmed);
  } catch {
    const repaired = trimmed
      .replace(/[\u0000-\u001f]+/g, " ")
      .replace(/,\s*([}\]])/g, "$1");
    try {
      return JSON.parse(repaired);
    } catch {
      return undefined;
    }
  }
}

function isRecipeType(type: unknown): boolean {
  const types = Array.isArray(type) ? type : [type];
  return types.some((t) => typeof t === "string" && /(^|[/:])recipe$/i.test(t.trim()));
}

/** Sucht Recipe-Knoten in beliebig verschachteltem JSON-LD (@graph, mainEntity, Arrays …). */
export function findRecipeNodes(node: unknown, depth = 0, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (depth > 8 || node == null || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const child of node) findRecipeNodes(child, depth + 1, out);
    return out;
  }
  const obj = node as Record<string, unknown>;
  if (isRecipeType(obj["@type"])) out.push(obj);
  for (const [key, value] of Object.entries(obj)) {
    if (key === "@context") continue;
    if (value && typeof value === "object") findRecipeNodes(value, depth + 1, out);
  }
  return out;
}

function siteNameFrom(root: HTMLElement, url: string, publisher?: unknown): string {
  const og = root.querySelector('meta[property="og:site_name"]')?.getAttribute("content");
  return (og && oneLine(og)) || asText(publisher) || new URL(url).hostname.replace(/^www\./, "");
}

function fromJsonLd(root: HTMLElement, url: string): ExtractedRecipe | null {
  const scripts = root
    .querySelectorAll("script")
    .filter((s) => (s.getAttribute("type") ?? "").toLowerCase().includes("ld+json"));
  const nodes = scripts.flatMap((s) => findRecipeNodes(parseJsonLoose(s.rawText)));
  if (nodes.length === 0) return null;

  // Bei mehreren Rezepten das mit den meisten Zutaten
  const node = nodes
    .map((n) => ({ n, count: asIngredients(n.recipeIngredient ?? n.ingredients).length }))
    .sort((a, b) => b.count - a.count)[0].n;

  const title = asText(node.name) ?? asText(node.headline);
  if (!title) return null;
  const prep = parseDuration(node.prepTime) ?? 0;
  const cook = parseDuration(node.cookTime) ?? 0;

  return {
    title,
    imageUrl: asImage(node.image ?? node.thumbnailUrl, url),
    servings: parseYield(node.recipeYield ?? node.yield),
    minutes: parseDuration(node.totalTime) ?? (prep + cook > 0 ? prep + cook : undefined),
    ingredients: dedupe(asIngredients(node.recipeIngredient ?? node.ingredients)),
    steps: asSteps(node.recipeInstructions),
    author: asText(node.author),
    siteName: siteNameFrom(root, url, node.publisher),
    category: asText(node.recipeCategory),
    declaredDiet: asDiet(node.suitableForDiet, node.keywords, node.recipeCategory),
    method: "json-ld",
  };
}

// ---------------------------------------------------------------- Microdata

function propValue(el: HTMLElement): string {
  const attr =
    el.getAttribute("content") ?? el.getAttribute("datetime") ?? el.getAttribute("src") ?? el.getAttribute("href");
  return attr ?? el.innerHTML;
}

function fromMicrodata(root: HTMLElement, url: string): ExtractedRecipe | null {
  const scope = root
    .querySelectorAll("[itemscope]")
    .find((el) => /schema\.org\/Recipe\b/i.test(el.getAttribute("itemtype") ?? ""));
  if (!scope) return null;

  // Nur Eigenschaften, deren nächster itemscope das Rezept selbst ist (nicht Autor, Bewertung …)
  const own = (name: string) =>
    scope.querySelectorAll(`[itemprop]`).filter((el) => {
      const props = (el.getAttribute("itemprop") ?? "").split(/\s+/);
      if (!props.includes(name)) return false;
      let parent = el.parentNode as HTMLElement | null;
      while (parent && parent !== scope) {
        if (parent.getAttribute?.("itemscope") !== undefined) return false;
        parent = parent.parentNode as HTMLElement | null;
      }
      return true;
    });
  const first = (name: string) => {
    const el = own(name)[0];
    return el ? propValue(el) : undefined;
  };

  const title = first("name") ? oneLine(first("name")!) : undefined;
  if (!title) return null;

  const ingredientEls = [...own("recipeIngredient"), ...own("ingredients")];
  const stepEls = own("recipeInstructions");
  const steps = stepEls.flatMap((el) => {
    const items = el.querySelectorAll("li");
    if (items.length > 0) return items.map((li) => cleanStep(oneLine(li.innerHTML))).filter(Boolean);
    const texts = el.querySelectorAll('[itemprop="text"]');
    if (texts.length > 0) return texts.map((t) => cleanStep(oneLine(t.innerHTML))).filter(Boolean);
    return asSteps(propValue(el));
  });

  return {
    title,
    imageUrl: absoluteUrl(first("image"), url),
    servings: parseYield(first("recipeYield") ? oneLine(first("recipeYield")!) : undefined),
    minutes: parseDuration(first("totalTime")) ?? parseDuration(first("cookTime")),
    ingredients: dedupe(ingredientEls.map((el) => oneLine(propValue(el))).filter(Boolean)),
    steps,
    author: first("author") ? oneLine(first("author")!) : undefined,
    siteName: siteNameFrom(root, url),
    category: first("recipeCategory") ? oneLine(first("recipeCategory")!) : undefined,
    declaredDiet: asDiet(first("suitableForDiet"), first("keywords")),
    method: "microdata",
  };
}

// ---------------------------------------------------------------- OpenGraph

function fromOpenGraph(root: HTMLElement, url: string): ExtractedRecipe | null {
  const meta = (prop: string) =>
    root.querySelector(`meta[property="${prop}"]`)?.getAttribute("content") ??
    root.querySelector(`meta[name="${prop}"]`)?.getAttribute("content");
  const title = meta("og:title") ?? root.querySelector("title")?.text;
  if (!title || !oneLine(title)) return null;
  return {
    title: oneLine(title),
    imageUrl: absoluteUrl(meta("og:image"), url),
    ingredients: [],
    steps: [],
    siteName: siteNameFrom(root, url),
    declaredDiet: [],
    method: "opengraph",
  };
}

// ---------------------------------------------------------------- Einstieg

export type ExtractResult =
  | { ok: true; recipe: ExtractedRecipe }
  | { ok: false; reason: "kein-rezept" | "ungueltig"; detail?: string };

export function extractRecipe(html: string, url: string): ExtractResult {
  const root = parse(html, { blockTextElements: { script: true, style: false, noscript: false, pre: true } });
  const candidate = fromJsonLd(root, url) ?? fromMicrodata(root, url) ?? fromOpenGraph(root, url);
  if (!candidate) return { ok: false, reason: "kein-rezept" };
  const parsed = ExtractedRecipeSchema.safeParse({
    ...candidate,
    ingredients: candidate.ingredients.slice(0, 120),
    steps: candidate.steps.slice(0, 80),
  });
  if (!parsed.success) return { ok: false, reason: "ungueltig", detail: z.prettifyError(parsed.error) };
  return { ok: true, recipe: parsed.data };
}
