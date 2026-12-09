import { describe, expect, it } from "vitest";
import { PRODUCT_BY_ID } from "@/lib/mock/products";
import { inferDiet, inferKind } from "@/lib/recipes/classify";
import { parseIngredient } from "@/lib/recipes/ingredient-parser";
import { matchIngredient, normalizeIngredient } from "@/lib/recipes/normalize";
import { unitLabel } from "@/lib/recipes/units";

const norm = (raw: string) => normalizeIngredient(parseIngredient(raw), PRODUCT_BY_ID);

describe("Zuordnung mit Konfidenz", () => {
  it.each([
    ["Hähnchenbrustfilet", "haehnchenbrust", 1],
    ["Hähnchenbrust", "haehnchenbrust", 1],
    ["frische Champignons", null, 0],
    ["rote Zwiebeln", "zwiebel", 1],
    ["große Zwiebeln", "zwiebel", 0.95],
    ["Hokkaidokürbis", "kuerbis", 1],
    ["Muskatkürbis", "kuerbis", 0.8],
    ["würziger Feta", "feta", 0.85],
    ["Zuchini", "zucchini", 0.7],
    ["Paprikapulver", "paprikapulver", 1],
    ["Sojahack", null, 0],
    ["Kokosmilch", "kokosmilch", 1],
    ["gehackte Tomaten", "dosentomaten", 1],
    ["Tomaten", "tomate", 1],
  ])("%s → %s", (name, key, minConfidence) => {
    const m = matchIngredient(name);
    if (key === null) {
      expect(m === null || m.confidence < 0.7).toBe(true);
    } else {
      expect(m?.info.key).toBe(key);
      expect(m!.confidence).toBeGreaterThanOrEqual(minConfidence as number);
    }
  });
});

describe("Normalisierung", () => {
  it("erzeugt das Zielformat aus dem Briefing", () => {
    const i = norm("2 EL Olivenöl, extra vergine");
    expect(i).toMatchObject({ amount: 2, unit: "EL", name: "Olivenöl", note: "extra vergine", pantry: true });
  });

  it("verknüpft Produkte und rechnet in die Basiseinheit um", () => {
    expect(norm("400 g Hähnchenbrustfilet")).toMatchObject({ productId: "haehnchen", baseQty: 400 });
    expect(norm("0,5 kg Kartoffeln")).toMatchObject({ productId: "kartoffeln", baseQty: 500 });
    expect(norm("2 Zwiebeln")).toMatchObject({ productId: "zwiebel", baseQty: 300 });
    expect(norm("1 Dose Kidneybohnen")).toMatchObject({ productId: "kidney", baseQty: 400 });
    expect(norm("2 Zehen Knoblauch")).toMatchObject({ productId: "knoblauch", baseQty: 0.2 });
    expect(norm("3 Knoblauchzehen")).toMatchObject({ productId: "knoblauch", baseQty: 0.3 });
    expect(norm("1 Becher Sahne")).toMatchObject({ productId: "sahne", baseQty: 200 });
    expect(norm("4 EL Teriyaki-Sauce")).toMatchObject({ productId: "teriyaki", baseQty: 60 });
    expect(norm("1 Tasse Basmatireis")).toMatchObject({ productId: "basmati", baseQty: 192 });
    expect(norm("300 g Zucchini")).toMatchObject({ productId: "zucchini", baseQty: 1.2 });
    expect(norm("2 EL Zitronensaft")).toMatchObject({ productId: "zitronen", baseQty: 0.75 });
  });

  it("nimmt bei Spannen die obere Menge für den Einkauf", () => {
    expect(norm("2-3 Karotten")).toMatchObject({ productId: "karotten", baseQty: 240, amount: 2, amountMax: 3 });
  });

  it("schätzt fehlende Mengen und markiert sie", () => {
    expect(norm("etwas Petersilie")).toMatchObject({ productId: "petersilie", baseQty: 1, qtyEstimated: true });
  });

  it("lässt Unbekanntes unverknüpft statt falsch zu raten", () => {
    const i = norm("200 g Champignons");
    expect(i.productId).toBeUndefined();
    expect(i.pantry).toBeUndefined();
  });

  it("erkennt Basis-Vorrat", () => {
    for (const raw of ["Salz", "1 TL Kreuzkümmel", "Pfeffer aus der Mühle", "500 ml Gemüsebrühe", "1 EL Sojasauce"]) {
      expect(norm(raw).pantry, raw).toBe(true);
    }
  });
});

describe("Einordnung", () => {
  it("leitet die Ernährung ab", () => {
    expect(inferDiet([{ name: "Linsen" }, { name: "Kokosmilch" }])).toEqual(["vegetarisch", "vegan"]);
    expect(inferDiet([{ name: "Linsen" }, { name: "Butter" }])).toEqual(["vegetarisch"]);
    expect(inferDiet([{ name: "Eier" }])).toEqual(["vegetarisch"]);
    expect(inferDiet([{ name: "Hähnchenbrust" }, { name: "Reis" }])).toEqual([]);
    expect(inferDiet([{ name: "Hühnerbrühe" }])).toEqual([]);
    expect(inferDiet([{ name: "Butter" }], ["vegan"])).toEqual(["vegetarisch", "vegan"]);
  });

  it("erkennt die Gerichtsart", () => {
    expect(inferKind("Cremige Tomaten-Pasta")).toBe("pasta");
    expect(inferKind("Rote Linsen Dal")).toBe("curry");
    expect(inferKind("Kürbisrisotto")).toBe("risotto");
    expect(inferKind("Omas Rinderroulade")).toBe("sonstiges");
  });

  it("bildet Plurale von Einheiten", () => {
    expect(unitLabel("Zehe", 2)).toBe("Zehen");
    expect(unitLabel("Zehe", 1)).toBe("Zehe");
    expect(unitLabel("g", 200)).toBe("g");
  });
});

describe("Ernährung – Fallstricke", () => {
  it("hält „gehackte Tomaten“ nicht für Fleisch", () => {
    expect(inferDiet([{ name: "gehackte Tomaten" }, { name: "Linsen" }])).toEqual(["vegetarisch", "vegan"]);
    expect(inferDiet([{ name: "Hackfleisch" }])).toEqual([]);
    expect(inferDiet([{ name: "Rinderhack" }])).toEqual([]);
    expect(inferDiet([{ name: "Hackbällchen" }])).toEqual([]);
  });
});
