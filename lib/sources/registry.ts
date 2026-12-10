/**
 * Rezeptquellen, einzeln abschaltbar über `RECIPE_SOURCES` (kommagetrennt).
 * Standard: alle vier. Eine Quelle ist nur „bereit“, wenn zusätzlich ihre Voraussetzungen erfüllt sind
 * (z. B. Instagram braucht ein Meta-App-Token, KI-Funktionen einen Anthropic-Schlüssel).
 *
 * Nur auf dem Server verwenden – liest Umgebungsvariablen.
 */

export const RECIPE_SOURCE_IDS = ["web", "tiktok", "instagram", "aiSearch"] as const;
export type RecipeSourceId = (typeof RECIPE_SOURCE_IDS)[number];

export interface RecipeSourceStatus {
  id: RecipeSourceId;
  label: string;
  /** In RECIPE_SOURCES eingeschaltet */
  enabled: boolean;
  /** Eingeschaltet und alle Voraussetzungen erfüllt */
  ready: boolean;
  /** Kurzer Hinweis für die Einstellungen, z. B. „kein Meta-Token hinterlegt“ */
  note: string;
}

export type Env = Readonly<Record<string, string | undefined>>;

const LABEL: Record<RecipeSourceId, string> = {
  web: "Rezeptseiten",
  tiktok: "TikTok",
  instagram: "Instagram",
  aiSearch: "KI-Websuche (Gerade viral)",
};

export function enabledSourceIds(env: Env = process.env): Set<RecipeSourceId> {
  const raw = env.RECIPE_SOURCES?.trim();
  if (!raw) return new Set(RECIPE_SOURCE_IDS);
  const wanted = raw.split(",").map((s) => s.trim());
  return new Set(RECIPE_SOURCE_IDS.filter((id) => wanted.includes(id)));
}

export function hasAiKey(env: Env = process.env): boolean {
  return Boolean(env.ANTHROPIC_API_KEY?.trim());
}

/** Meta-App-Token für Instagram-oEmbed: „APP_ID|CLIENT_TOKEN“ */
export function instagramToken(env: Env = process.env): string | null {
  const token = env.META_OEMBED_TOKEN?.trim();
  return token ? token : null;
}

export function recipeSourceStatuses(env: Env = process.env): RecipeSourceStatus[] {
  const enabled = enabledSourceIds(env);
  const ai = hasAiKey(env);
  return RECIPE_SOURCE_IDS.map((id) => {
    const on = enabled.has(id);
    let ready = on;
    let note = on ? "aktiv" : "ausgeschaltet";
    if (on && (id === "tiktok" || id === "instagram") && !ai) {
      note = "aktiv – ohne KI-Schlüssel nur Titel und Link, Zutaten selbst ergänzen";
    }
    if (on && id === "instagram" && !instagramToken(env)) {
      ready = false;
      note = "aus – kein Meta-App-Token hinterlegt";
    }
    if (on && id === "aiSearch" && !ai) {
      ready = false;
      note = "aus – kein Anthropic-Schlüssel hinterlegt";
    }
    return { id, label: LABEL[id], enabled: on, ready, note };
  });
}

export function isSourceReady(id: RecipeSourceId, env: Env = process.env): boolean {
  return recipeSourceStatuses(env).find((s) => s.id === id)?.ready ?? false;
}
