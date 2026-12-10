import { describe, expect, it } from "vitest";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";
import { RECIPES } from "@/lib/mock/recipes";
import { TELLER_RECIPES } from "@/lib/mock/teller-recipes";

describe("Teller-Sammlung", () => {
  it("hat genug Abwechslung: viele Rezepte, davon reichlich mit Fleisch oder Fisch", () => {
    expect(RECIPES.length).toBeGreaterThanOrEqual(70);
    expect(
      RECIPES.filter((r) => r.diet.length === 0).length,
    ).toBeGreaterThanOrEqual(30);
    expect(
      RECIPES.filter((r) => r.diet.includes("vegetarisch")).length,
    ).toBeGreaterThanOrEqual(25);
  });

  it("eindeutige IDs und keine erfundenen Links", () => {
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length);
    for (const r of RECIPES) {
      expect(r.source).toEqual({
        kind: "teller",
        name: "Teller-Rezept",
        url: "",
      });
      expect(r.viral).toBeFalsy();
    }
  });

  it.each(TELLER_RECIPES.map((d) => [d.id, d] as const))(
    "%s: jede Zutat hat ein Produkt oder ist Vorrat, mit echter Menge",
    (id) => {
      const recipe = RECIPES.find((r) => r.id === id)!;
      const problems = recipe.ingredients
        .filter(
          (i) =>
            !(
              i.pantry ||
              (i.productId &&
                CATALOG_BY_ID.has(i.productId) &&
                i.baseQty > 0 &&
                !i.qtyEstimated)
            ),
        )
        .map(
          (i) =>
            `${i.amount ?? ""} ${i.unit} ${i.name} → ${i.productId ?? "?"} ${i.baseQty}${i.qtyEstimated ? " (geschätzt)" : ""}`,
        );
      expect(problems).toEqual([]);
      expect(recipe.steps.length).toBeGreaterThanOrEqual(3);
    },
  );
});
