import type { RecipeSourceKind } from "@/lib/core/types";

export type DetectedSource =
  | { ok: true; kind: RecipeSourceKind; url: URL }
  | { ok: false; reason: "leer" | "ungueltig" };

/** Erkennt, ob ein eingefügter Link von TikTok, Instagram oder einer Rezeptseite stammt. */
export function detectRecipeSource(input: string): DetectedSource {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, reason: "leer" };
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return { ok: false, reason: "ungueltig" };
  }
  if (!["http:", "https:"].includes(url.protocol) || !url.hostname.includes(".")) {
    return { ok: false, reason: "ungueltig" };
  }
  const host = url.hostname.toLowerCase().replace(/^www\.|^m\./, "");
  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) return { ok: true, kind: "tiktok", url };
  if (host === "instagram.com" || host === "instagr.am") return { ok: true, kind: "instagram", url };
  return { ok: true, kind: "web", url };
}
