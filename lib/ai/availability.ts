import { extractRecipeWithClaude, type RecipeExtractor } from "./recipe-extraction";
import { hasAiKey, type Env } from "@/lib/sources/registry";

/** KI-Extraktion, sofern ein Schlüssel hinterlegt ist – sonst null (Import läuft dann ohne KI). */
export function recipeExtractor(env: Env = process.env): RecipeExtractor | null {
  return hasAiKey(env) ? extractRecipeWithClaude : null;
}
