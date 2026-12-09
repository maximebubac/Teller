/**
 * Live-Check des Rezept-Imports gegen echte Rezeptseiten.
 *
 *   npm run check:import                 → die 10 Standard-Links unten
 *   npm run check:import -- <url> <url>  → eigene Links
 *   npm run check:import -- --fixtures   → offline gegen tests/fixtures/recipes
 *
 * Schreibt nichts in die Datenbank. Pro Link genau ein Abruf (kein Crawling).
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { PRODUCT_BY_ID } from "@/lib/mock/products";
import { fetchPage } from "@/lib/net/safe-fetch";
import { buildRecipe } from "@/lib/recipes/build";
import { extractRecipe } from "@/lib/recipes/extract";

/** Zehn verschiedene deutschsprachige Rezeptseiten (Portale, Blogs, Händler, Medien, Krankenkasse). */
const DEFAULT_URLS = [
  "https://www.rewe.de/rezepte/rote-linsen-dal-basmati-reis/",
  "https://www.lecker.de/chili-sin-carne-83256.html",
  "https://madamecuisine.de/linsen-dal/",
  "https://utopia.de/ratgeber/kuerbis-risotto-so-gelingt-das-herbstliche-rezept/",
  "https://www.dm.de/tipps-und-trends/rezepte/kuerbis-risotto-2408836",
  "https://www.apotheken-umschau.de/gesund-bleiben/ernaehrung/rezepte/kuerbis-risotto-738437.html",
  "https://www.t-online.de/leben/essen-und-trinken/rezepte/id_100338772/herbstliches-kuerbisrisotto-mit-walnuessen-und-parmesan-einfach-und-schnell-zubereitet.html",
  "https://www.srf.ch/radio-srf-1/kochen/rezepte/wuerziges-dal-aus-roten-linsen",
  "https://www.tk.de/techniker/gesundheit-foerdern/gesunde-ernaehrung/rezepte/vegane-rezepte/rote-linsen-dal-mit-brokkoli-bohnen-gemuese-2079830",
  "https://www.kaufda.de/insights/schnelles-rezept-fuer-linsen-dal/",
];

interface Row {
  source: string;
  ok: boolean;
  method?: string;
  title?: string;
  servings?: number;
  minutes?: number;
  ingredients?: number;
  /** Anteil der Zutaten mit Produkt oder Vorrat */
  matchedPct?: number;
  steps?: number;
  status?: string;
  warnings?: string[];
  unmatched?: string[];
  error?: string;
}

function analyse(source: string, html: string, url: string): Row {
  const extracted = extractRecipe(html, url);
  if (!extracted.ok) return { source, ok: false, error: extracted.reason + (extracted.detail ? `: ${extracted.detail}` : "") };
  const { recipe, warnings } = buildRecipe(extracted.recipe, url, PRODUCT_BY_ID);
  const known = recipe.ingredients.filter((i) => i.productId || i.pantry);
  return {
    source,
    ok: true,
    method: extracted.recipe.method,
    title: recipe.title,
    servings: recipe.servings,
    minutes: recipe.minutes,
    ingredients: recipe.ingredients.length,
    matchedPct: recipe.ingredients.length ? Math.round((known.length / recipe.ingredients.length) * 100) : 0,
    steps: recipe.steps.length,
    status: recipe.status ?? "vollstaendig",
    warnings,
    unmatched: recipe.ingredients.filter((i) => !i.productId && !i.pantry).map((i) => i.name),
  };
}

async function fromUrls(urls: string[]): Promise<Row[]> {
  const rows: Row[] = [];
  for (const url of urls) {
    try {
      const page = await fetchPage(url);
      rows.push(analyse(url, page.html, page.url));
    } catch (error) {
      rows.push({ source: url, ok: false, error: error instanceof Error ? error.message : String(error) });
    }
    // Höflich bleiben: kurze Pause zwischen verschiedenen Seiten
    await new Promise((r) => setTimeout(r, 500));
  }
  return rows;
}

async function fromFixtures(): Promise<Row[]> {
  const dir = path.join(process.cwd(), "tests/fixtures/recipes");
  const files = (await readdir(dir)).filter((f) => f.endsWith(".html")).sort();
  return Promise.all(
    files.map(async (file) => analyse(file, await readFile(path.join(dir, file), "utf8"), `https://fixture.example/${file}`)),
  );
}

function print(rows: Row[]): void {
  for (const row of rows) {
    console.log(`\n${row.ok ? "✓" : "✗"} ${row.source}`);
    if (!row.ok) {
      console.log(`  Fehler: ${row.error}`);
      continue;
    }
    console.log(`  ${row.title}  [${row.method}, ${row.status}]`);
    console.log(
      `  ${row.servings} Port. · ${row.minutes || "?"} Min · ${row.ingredients} Zutaten (${row.matchedPct} % zugeordnet) · ${row.steps} Schritte`,
    );
    if (row.unmatched?.length) console.log(`  ohne Produkt: ${row.unmatched.join(", ")}`);
    for (const w of row.warnings ?? []) console.log(`  Hinweis: ${w}`);
  }
  const ok = rows.filter((r) => r.ok);
  const avg = ok.length ? Math.round(ok.reduce((s, r) => s + (r.matchedPct ?? 0), 0) / ok.length) : 0;
  console.log(`\n${ok.length}/${rows.length} importiert · im Schnitt ${avg} % der Zutaten zugeordnet`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const rows = args.includes("--fixtures") ? await fromFixtures() : await fromUrls(args.length ? args : DEFAULT_URLS);
  print(rows);
  if (rows.some((r) => !r.ok)) process.exitCode = 1;
}

void main();
