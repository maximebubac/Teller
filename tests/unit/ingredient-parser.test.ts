import { describe, expect, it } from "vitest";
import { parseIngredient } from "@/lib/recipes/ingredient-parser";

const p = (raw: string) => {
  const { amount, amountMax, unit, name, note } = parseIngredient(raw);
  return { amount, amountMax, unit, name, note };
};

describe("Zutaten-Parser", () => {
  it.each([
    ["2 EL Olivenöl, extra vergine", { amount: 2, unit: "EL", name: "Olivenöl", note: "extra vergine" }],
    ["200 g Mehl", { amount: 200, unit: "g", name: "Mehl" }],
    ["200g Mehl", { amount: 200, unit: "g", name: "Mehl" }],
    ["1,5 kg Kartoffeln", { amount: 1.5, unit: "kg", name: "Kartoffeln" }],
    ["0.5 l Milch", { amount: 0.5, unit: "l", name: "Milch" }],
    ["½ TL Salz", { amount: 0.5, unit: "TL", name: "Salz" }],
    ["1½ Tassen Reis", { amount: 1.5, unit: "Tasse", name: "Reis" }],
    ["1 1/2 cups rice", { amount: 1.5, unit: "Tasse", name: "rice" }],
    ["1/4 Teel. Zimt", { amount: 0.25, unit: "TL", name: "Zimt" }],
    ["2-3 Zehen Knoblauch", { amount: 2, amountMax: 3, unit: "Zehe", name: "Knoblauch" }],
    ["2 bis 3 Karotten", { amount: 2, amountMax: 3, unit: "", name: "Karotten" }],
    ["3 Eier (Größe M)", { amount: 3, unit: "", name: "Eier", note: "Größe M" }],
    ["1 Dose Kidneybohnen (400 g)", { amount: 1, unit: "Dose", name: "Kidneybohnen", note: "400 g" }],
    ["1 große Dose gehackte Tomaten", { amount: 1, unit: "Dose", name: "gehackte Tomaten", note: "große" }],
    ["Eine Prise Muskat", { amount: 1, unit: "Prise", name: "Muskat" }],
    ["zwei Zwiebeln, fein gewürfelt", { amount: 2, unit: "", name: "Zwiebeln", note: "fein gewürfelt" }],
    ["Salz und Pfeffer", { amount: null, unit: "", name: "Salz und Pfeffer" }],
    ["Salz und Pfeffer zum Abschmecken", { amount: null, name: "Salz und Pfeffer", note: "zum Abschmecken" }],
    ["etwas Petersilie", { amount: null, name: "Petersilie", note: "etwas" }],
    ["ca. 150 ml Sahne", { amount: 150, unit: "ml", name: "Sahne" }],
    ["1 Bund Petersilie", { amount: 1, unit: "Bund", name: "Petersilie" }],
    ["1 Bund", { amount: 1, unit: "", name: "Bund" }],
    ["4 Scheiben Toastbrot", { amount: 4, unit: "Scheibe", name: "Toastbrot" }],
    ["2 tbsp olive oil", { amount: 2, unit: "EL", name: "olive oil" }],
    ["1 can of chickpeas", { amount: 1, unit: "Dose", name: "chickpeas" }],
    ["Ei", { amount: null, unit: "", name: "Ei" }],
    ["▢ 400 g Hähnchenbrustfilet", { amount: 400, unit: "g", name: "Hähnchenbrustfilet" }],
    ["1 Pck. Backpulver", { amount: 1, unit: "Päckchen", name: "Backpulver" }],
    ["<b>100 g</b> Feta", { amount: 100, unit: "g", name: "Feta" }],
  ])("%s", (raw, expected) => {
    expect(p(raw)).toMatchObject(expected);
  });

  it("behält die Originalzeile", () => {
    expect(parseIngredient(" 2 EL Öl ").raw).toBe("2 EL Öl");
  });
});

describe("Saft/Abrieb von Früchten", () => {
  it.each([
    ["Saft einer Limette", 1, "Limette", "Saft"],
    ["Abrieb von 1 Bio-Zitrone", 1, "Bio-Zitrone", "Abrieb"],
    ["Saft und Abrieb einer halben Orange", 0.5, "Orange", "Saft und Abrieb"],
    ["Saft von zwei Zitronen", 2, "Zitronen", "Saft"],
  ])("%s", (raw, amount, name, note) => {
    const p = parseIngredient(raw);
    expect(p).toMatchObject({ amount, name, unit: "" });
    expect(p.note).toBe(note);
  });

  it("lässt „Saftschinken“ in Ruhe", () => {
    expect(parseIngredient("Saftschinken").name).toBe("Saftschinken");
  });
});
