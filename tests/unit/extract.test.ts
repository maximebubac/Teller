import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PRODUCT_BY_ID } from "@/lib/mock/products";
import { buildRecipe, canonicalSourceUrl, recipeIdFor, shortTitleFor } from "@/lib/recipes/build";
import { decodeEntities, extractRecipe, parseDuration, parseYield } from "@/lib/recipes/extract";

const fixture = (name: string) => readFileSync(join(__dirname, "../fixtures/recipes", `${name}.html`), "utf8");

interface Expectation {
  url: string;
  title: string;
  method: "json-ld" | "microdata" | "opengraph";
  servings?: number;
  minutes?: number;
  ingredients: number;
  steps: number;
  siteName?: string;
  image?: string;
  diet?: string[];
  firstStep?: string;
}

const CASES: Record<string, Expectation> = {
  "01-portal-single-object": {
    url: "https://kochportal.example.com/rezepte/dal", title: "Rote-Linsen-Dal mit Reis", method: "json-ld",
    servings: 4, minutes: 35, ingredients: 10, steps: 4, siteName: "Kochportal Beispiel",
    image: "https://img.example.com/dal-1200.jpg", diet: ["vegetarisch", "vegan"],
  },
  "02-blog-graph-sections": {
    url: "https://blog.example.com/suesskartoffel-curry/", title: "Süßkartoffel-Curry mit Kichererbsen", method: "json-ld",
    servings: 4, minutes: 45, ingredients: 8, steps: 4, image: "https://blog.example.com/wp-content/uploads/curry-1x1.jpg",
    diet: ["vegetarisch", "vegan"],
  },
  "03-top-level-array": {
    url: "https://markt.example.com/rezepte/kuerbisrisotto", title: "Kürbisrisotto mit Salbei", method: "json-ld",
    servings: 2, minutes: 60, ingredients: 7, steps: 5, image: "https://markt.example.com/bilder/kuerbisrisotto.jpg",
    diet: ["vegetarisch"],
  },
  "04-type-array-html": {
    url: "https://news.example.com/chili", title: "Chili sin Carne", method: "json-ld",
    servings: 4, minutes: 45, ingredients: 8, steps: 3, image: "https://news.example.com/img/chili.jpg",
    diet: ["vegetarisch", "vegan"], firstStep: "Zwiebel und Paprika würfeln und in Öl anbraten.",
  },
  "05-broken-json": {
    url: "https://pasta.example.com/limone", title: "Pasta al Limone", method: "json-ld",
    servings: 2, minutes: 20, ingredients: 5, steps: 3, siteName: "pasta.example.com", diet: ["vegetarisch"],
  },
  "06-microdata": {
    url: "https://gesund.example.com/rezepte/shakshuka", title: "Shakshuka mit Feta", method: "microdata",
    servings: 2, minutes: 25, ingredients: 7, steps: 4, image: "https://gesund.example.com/media/shakshuka.jpg",
    diet: ["vegetarisch"],
  },
  "07-entities-imageobject": {
    url: "https://apotheke.example.com/rezepte/ofengemuese", title: "Ofengemüse & Feta vom Blech", method: "json-ld",
    servings: 3, minutes: 40, ingredients: 7, steps: 3, siteName: "Apotheken Magazin Beispiel",
    image: "https://apotheke.example.com/i/ofen.webp", firstStep: "Ofen auf 200 °C vorheizen.",
  },
  "08-english": {
    url: "https://goodfood.example.com/recipes/chickpea-curry", title: "Easy chickpea curry", method: "json-ld",
    servings: 4, minutes: 75, ingredients: 8, steps: 3, firstStep: "Fry the onions in oil until soft.",
  },
  "09-opengraph-only": {
    url: "https://prospekte.example.com/insights/linsen-dal", title: "Schnelles Rezept für Linsen-Dal", method: "opengraph",
    ingredients: 0, steps: 0, siteName: "Prospekt Magazin Beispiel", image: "https://prospekte.example.com/insights/dal.jpg",
  },
  "10-webpage-mainentity": {
    url: "https://kasse.example.com/rezepte/gnocchi", title: "Gnocchi-Pfanne mit Spinat", method: "json-ld",
    servings: 2, minutes: 40, ingredients: 7, steps: 3, firstStep: "Gnocchi in einer Pfanne goldbraun braten.",
    diet: ["vegetarisch"],
  },
};

describe.each(Object.entries(CASES))("Fixture %s", (name, exp) => {
  const result = extractRecipe(fixture(name), exp.url);

  it("findet das Rezept mit der erwarteten Methode", () => {
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.recipe.method).toBe(exp.method);
    expect(result.recipe.title).toBe(exp.title);
    expect(result.recipe.ingredients).toHaveLength(exp.ingredients);
    expect(result.recipe.steps).toHaveLength(exp.steps);
    if (exp.servings !== undefined) expect(result.recipe.servings).toBe(exp.servings);
    if (exp.minutes !== undefined) expect(result.recipe.minutes).toBe(exp.minutes);
    if (exp.siteName) expect(result.recipe.siteName).toBe(exp.siteName);
    if (exp.image) expect(result.recipe.imageUrl).toBe(exp.image);
    if (exp.firstStep) expect(result.recipe.steps[0]).toBe(exp.firstStep);
  });

  it("enthält keine HTML-Reste oder Entities", () => {
    if (!result.ok) return;
    for (const text of [result.recipe.title, ...result.recipe.ingredients, ...result.recipe.steps]) {
      expect(text).not.toMatch(/<[a-z/]|&[a-z#0-9]+;/i);
    }
  });

  it("strukturiert die Zutaten", () => {
    if (!result.ok) return;
    const { recipe } = buildRecipe(result.recipe, exp.url, PRODUCT_BY_ID);
    if (exp.diet) expect(recipe.diet).toEqual(exp.diet);
    if (exp.ingredients === 0) {
      expect(recipe.status).toBe("unvollstaendig");
      return;
    }
    expect(recipe.status).toBe("vollstaendig");
    // Mindestens 70 % der Zutaten sind Vorrat oder einem Produkt mit Preis zugeordnet
    const known = recipe.ingredients.filter((i) => i.pantry || i.productId).length;
    expect(known / recipe.ingredients.length).toBeGreaterThanOrEqual(0.7);
    for (const ing of recipe.ingredients) expect(ing.name.length).toBeGreaterThan(0);
  });
});

describe("Details der Extraktion", () => {
  it("parst Dauer und Portionen", () => {
    expect(parseDuration("PT1H30M")).toBe(90);
    expect(parseDuration("P0DT0H45M")).toBe(45);
    expect(parseDuration("PT0.5H")).toBe(30);
    expect(parseDuration("1 Std. 15 Min.")).toBe(75);
    expect(parseDuration("PT0S")).toBeUndefined();
    expect(parseYield(["4", "4 Portionen"])).toBe(4);
    expect(parseYield("Serves 6")).toBe(6);
    expect(parseYield("2-3 Personen")).toBe(2);
    expect(parseYield(undefined)).toBeUndefined();
  });

  it("dekodiert Entities, auch doppelt kodierte", () => {
    expect(decodeEntities("Salz &amp;amp; Pfeffer")).toBe("Salz & Pfeffer");
    expect(decodeEntities("2&#8211;3 &frac12;")).toBe("2–3 ½");
  });

  it("verwirft Seiten ohne Titel und Rezept", () => {
    expect(extractRecipe("<html><body>nichts</body></html>", "https://x.example.com/").ok).toBe(false);
  });

  it("weist ungültige Bild-URLs zurück, statt sie zu speichern", () => {
    const html = `<script type="application/ld+json">{"@type":"Recipe","name":"X","image":"javascript:alert(1)","recipeIngredient":["1 Ei"]}</script>`;
    const r = extractRecipe(html, "https://x.example.com/");
    expect(r.ok && r.recipe.imageUrl).toBeFalsy();
  });

  it("verknüpft Zutaten der Blog-Fixture mit Produkten", () => {
    const r = extractRecipe(fixture("02-blog-graph-sections"), "https://blog.example.com/x");
    if (!r.ok) throw new Error("kein Rezept");
    const { recipe } = buildRecipe(r.recipe, "https://blog.example.com/x", PRODUCT_BY_ID);
    expect(recipe.ingredients[0]).toMatchObject({ amount: 600, unit: "g", name: "Süßkartoffeln", productId: "suesskartoffel", baseQty: 600 });
    expect(recipe.ingredients[1]).toMatchObject({ unit: "Dose", productId: "kichererbsen", baseQty: 400, note: "abgetropft" });
    expect(recipe.ingredients.find((i) => i.name === "Rapsöl")?.pantry).toBe(true);
    expect(recipe.kind).toBe("curry");
  });
});

describe("IDs und Titel", () => {
  it("vergibt stabile IDs je Link", () => {
    expect(recipeIdFor("Pasta al Limone", "https://a.example.com/x")).toBe(recipeIdFor("Pasta al Limone", "https://a.example.com/x"));
    expect(recipeIdFor("Pasta al Limone", "https://a.example.com/x")).toMatch(/^pasta-al-limone-[0-9a-f]{8}$/);
    expect(recipeIdFor("Pasta", "https://a.example.com/x")).not.toBe(recipeIdFor("Pasta", "https://b.example.com/x"));
  });

  it("kürzt Titel sinnvoll", () => {
    expect(shortTitleFor("Rote Linsen Dal mit Basmati-Reis")).toBe("Rote Linsen Dal");
    expect(shortTitleFor("Kürbisrisotto")).toBe("Kürbisrisotto");
  });

  it("entfernt Tracking-Parameter aus der Quell-URL", () => {
    expect(canonicalSourceUrl("https://a.example.com/r?id=3&utm_source=x&fbclid=y#top")).toBe("https://a.example.com/r?id=3");
  });
});
