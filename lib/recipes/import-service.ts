import type { Recipe } from "@/lib/core/types";
import type { Db } from "@/lib/db/client";
import { findImportedBySourceUrl, saveRecipe } from "@/lib/db/recipes-repo";
import { fetchPage, FetchPageError, type FetchPageOptions } from "@/lib/net/safe-fetch";
import { buildRecipe, canonicalSourceUrl } from "./build";
import { extractRecipe } from "./extract";
import type { ProductLookup } from "./normalize";

export type ImportResult =
  | { ok: true; recipe: Recipe; warnings: string[]; existing: boolean }
  | { ok: false; status: number; message: string };

/** Link → Abruf → Extraktion → Normalisierung → Datenbank. */
export async function importRecipeFromUrl(
  db: Db,
  input: string,
  products: ProductLookup,
  fetchOptions?: FetchPageOptions,
): Promise<ImportResult> {
  let canonical: string;
  try {
    canonical = canonicalSourceUrl(input);
  } catch {
    return { ok: false, status: 400, message: "Das ist kein gültiger Link." };
  }

  const existing = await findImportedBySourceUrl(db, canonical);
  if (existing) return { ok: true, recipe: existing, warnings: [], existing: true };

  let page;
  try {
    page = await fetchPage(canonical, fetchOptions);
  } catch (error) {
    if (error instanceof FetchPageError) {
      const status = error.code === "ungueltige-url" || error.code === "nicht-erlaubt" ? 400 : 502;
      return { ok: false, status, message: error.message };
    }
    throw error;
  }

  const extracted = extractRecipe(page.html, page.url);
  if (!extracted.ok) {
    return {
      ok: false,
      status: 422,
      message:
        extracted.reason === "kein-rezept"
          ? "Auf dieser Seite wurde kein Rezept gefunden."
          : "Das Rezept auf dieser Seite ist unvollständig oder fehlerhaft ausgezeichnet.",
    };
  }

  // Als Quelle zählt der eingegebene Link (nicht die Ziel-URL nach Weiterleitungen),
  // damit ein erneuter Import desselben Links das Rezept wiederfindet.
  const { recipe, warnings } = buildRecipe(extracted.recipe, canonical, products);
  await saveRecipe(db, recipe);
  return { ok: true, recipe, warnings, existing: false };
}
