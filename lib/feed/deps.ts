import { aiModel, getAnthropic } from "@/lib/ai/client";
import { recipeExtractor } from "@/lib/ai/availability";
import type { Db } from "@/lib/db/client";
import { CATALOG_BY_ID } from "@/lib/prices/catalog";
import { importRecipeFromUrl } from "@/lib/recipes/import-service";
import { importSocialRecipe } from "@/lib/recipes/social-import";
import { isSourceReady } from "@/lib/sources/registry";
import type { ViralFeedDeps } from "./service";
import { createViralSearch } from "./viral-search";

/** Produktions-Abhängigkeiten des Viral-Feeds (Claude-Websuche + normale Importwege). */
export function viralFeedDeps(db: Db): ViralFeedDeps {
  const client = getAnthropic();
  return {
    search: client && isSourceReady("aiSearch") ? createViralSearch(client, aiModel()) : null,
    importWeb: (url) => importRecipeFromUrl(db, url, CATALOG_BY_ID),
    importSocial: (platform, url) => importSocialRecipe(db, { platform, url }, CATALOG_BY_ID, { extractor: recipeExtractor() }),
    sourceReady: isSourceReady,
  };
}

