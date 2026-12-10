import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/lib/db/client";
import { deleteImportedRecipe, findImportedBySourceUrl, getRecipe, listRecipes, saveRecipe } from "@/lib/db/recipes-repo";
import { writeJobRun } from "@/lib/db/feed-repo";
import { BUILTIN_JOB, syncBuiltinRecipes } from "@/lib/db/seed";
import { PRODUCT_BY_ID } from "@/lib/mock/products";
import { RECIPES } from "@/lib/mock/recipes";
import { buildRecipe } from "@/lib/recipes/build";
import { extractRecipe } from "@/lib/recipes/extract";

let dir: string;
let db: Db;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "teller-db-"));
  db = await openDb(`file:${join(dir, "test.db")}`);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("Datenbank", () => {
  it("legt beim ersten Start die Teller-Sammlung an – und nur einmal", async () => {
    expect((await listRecipes(db)).length).toBe(RECIPES.length);
    expect(await syncBuiltinRecipes(db)).toBe(false);
  });

  it("liest mitgelieferte Rezepte unverändert zurück", async () => {
    for (const id of ["teriyaki-bowl", "klassische-lasagne"]) {
      const original = RECIPES.find((r) => r.id === id)!;
      expect(await getRecipe(db, id)).toEqual({ ...original, status: "vollstaendig" });
    }
  });

  it("zieht eine neue Fassung der Sammlung nach, ohne importierte Rezepte anzufassen", async () => {
    const lasagne = RECIPES.find((r) => r.id === "klassische-lasagne")!;
    // Alter Stand: veraltetes Beispiel, geändertes Rezept, ein eigener Import
    await saveRecipe(db, { ...lasagne, id: "altes-beispiel", title: "Gibt es nicht mehr" });
    await saveRecipe(db, { ...lasagne, title: "Alte Lasagne" });
    const web = { kind: "web" as const, name: "Blog", url: "https://blog.example.com/x" };
    await saveRecipe(db, { ...lasagne, id: "mein-import", imported: true, source: web });
    await writeJobRun(db, { job: BUILTIN_JOB, ranOn: "2026-01-01", ok: true, count: 0, message: "alt" });

    expect(await syncBuiltinRecipes(db)).toBe(true);
    expect(await getRecipe(db, "altes-beispiel")).toBeNull();
    expect((await getRecipe(db, "klassische-lasagne"))?.title).toBe(lasagne.title);
    expect(await getRecipe(db, "mein-import")).not.toBeNull();
    expect(await deleteImportedRecipe(db, "mein-import")).toBe(true);
  });

  it("speichert ein importiertes Rezept samt Zutaten und findet es über den Link", async () => {
    const url = "https://blog.example.com/suesskartoffel-curry/";
    const html = readFileSync(join(__dirname, "../fixtures/recipes/02-blog-graph-sections.html"), "utf8");
    const extracted = extractRecipe(html, url);
    if (!extracted.ok) throw new Error("kein Rezept");
    const { recipe } = buildRecipe(extracted.recipe, url, PRODUCT_BY_ID);
    await saveRecipe(db, recipe);

    const loaded = await findImportedBySourceUrl(db, url);
    expect(loaded?.id).toBe(recipe.id);
    expect(loaded?.ingredients).toEqual(recipe.ingredients);
    expect(loaded?.steps).toEqual(recipe.steps);
    expect(loaded?.imported).toBe(true);
    expect((await listRecipes(db))[0].id).toBe(recipe.id); // importierte zuerst

    // Erneutes Speichern ersetzt, statt zu verdoppeln
    await saveRecipe(db, { ...recipe, title: "Neu" });
    const again = await getRecipe(db, recipe.id);
    expect(again?.title).toBe("Neu");
    expect(again?.ingredients).toHaveLength(recipe.ingredients.length);

    expect(await deleteImportedRecipe(db, recipe.id)).toBe(true);
    expect(await getRecipe(db, recipe.id)).toBeNull();
  });

  it("löscht keine mitgelieferten Rezepte", async () => {
    expect(await deleteImportedRecipe(db, "teriyaki-bowl")).toBe(false);
    expect(await getRecipe(db, "teriyaki-bowl")).not.toBeNull();
  });
});
