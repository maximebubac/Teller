import { describe, expect, it } from "vitest";
import { RECIPES, RECIPE_BY_ID } from "@/lib/mock/recipes";
import { artSpecFor, mix } from "@/lib/recipes/visual";

const spec = (id: string) => artSpecFor(RECIPE_BY_ID.get(id)!);

describe("Teller-Illustration", () => {
  it("leitet Anordnung und Hauptzutat aus den Zutaten ab", () => {
    expect(spec("klassische-lasagne").protein?.shape).toBe("stuecke");
    expect(spec("lachs-zitronen-couscous")).toMatchObject({ layout: "teller", protein: { shape: "filet" } });
    expect(spec("spaghetti-carbonara")).toMatchObject({ layout: "pasta", carb: { id: "spaghetti" } });
    expect(spec("butter-chicken").layout).toBe("schale");
    expect(spec("pizza-margherita-rucola").layout).toBe("flach");
    expect(spec("gyros-bowl-tzatziki").layout).toBe("bowl");
    expect(spec("bratwurst-pueree-erbsen").protein?.shape).toBe("wurst");
  });

  it("Suppen und Eintöpfe haben eine passende Grundfarbe", () => {
    expect(spec("rindergulasch-kartoffeln").base).not.toBeNull();
    const gulasch = parseInt(spec("rindergulasch-kartoffeln").base!.slice(1, 3), 16);
    expect(gulasch).toBeLessThan(0x90); // dunkel, nicht rosa
    expect(spec("lauch-kartoffel-suppe").base).not.toBe(spec("tomatensuppe").base);
  });

  it("ist deterministisch und für jedes Rezept zeichenbar", () => {
    for (const r of RECIPES) {
      const s = artSpecFor(r);
      expect(artSpecFor(r)).toEqual(s);
      expect(s.carb || s.protein || s.veg.length > 0 || s.base).toBeTruthy();
    }
  });

  it("mischt Farben", () => {
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mix("#ff0000", "#0000ff", 0)).toBe("#ff0000");
  });
});
