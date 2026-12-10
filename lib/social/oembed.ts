import { z } from "zod";
import type { Env } from "@/lib/sources/registry";
import { instagramToken } from "@/lib/sources/registry";

/**
 * Offizielle oEmbed-Schnittstellen von TikTok und Instagram (Meta).
 * Kein Scraping, kein Video-Download: Wir fragen nur die öffentlich dokumentierten Endpunkte nach
 * Titel/Beschreibung, Creator und Vorschaubild. Das Video selbst bleibt beim Anbieter und wird
 * nur verlinkt.
 *
 * - TikTok:    https://www.tiktok.com/oembed?url=…   (ohne Schlüssel)
 * - Instagram: https://graph.facebook.com/v25.0/instagram_oembed?url=…&access_token=APP_ID|CLIENT_TOKEN
 *   (braucht eine Meta-App mit „oEmbed Read“; ohne Token ist der Adapter aus)
 *
 * Alle Felder sind optional: Meta hat in der Vergangenheit Felder (z. B. Vorschaubild, Autor)
 * aus der Antwort entfernt – fehlt etwas, wird das Rezept „unvollständig“ statt zu scheitern.
 */

export type SocialPlatform = "tiktok" | "instagram";

export const OEmbedSchema = z.object({
  title: z.string().max(5000).optional().catch(undefined),
  author_name: z.string().max(200).optional().catch(undefined),
  author_url: z.url({ protocol: /^https$/ }).max(500).optional().catch(undefined),
  thumbnail_url: z.url({ protocol: /^https$/ }).max(2000).optional().catch(undefined),
  provider_name: z.string().max(100).optional().catch(undefined),
});

export interface SocialPost {
  platform: SocialPlatform;
  url: string;
  /** Beschreibung/Caption des Beitrags (TikTok liefert sie als `title`) */
  caption: string | null;
  /** „@nudelnmitnina“ */
  creator: string | null;
  creatorUrl: string | null;
  thumbnailUrl: string | null;
}

export class OEmbedError extends Error {
  constructor(
    readonly code: "nicht-erlaubt" | "nicht-gefunden" | "kein-token" | "netzwerk" | "ungueltig",
    message: string,
  ) {
    super(message);
    this.name = "OEmbedError";
  }
}

export interface OEmbedOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  env?: Env;
}

const PLATFORM_LABEL: Record<SocialPlatform, string> = { tiktok: "TikTok", instagram: "Instagram" };

/** Nur Links auf einzelne Beiträge – keine Profile, Hashtags oder Suchseiten. */
export function isPostUrl(platform: SocialPlatform, url: URL): boolean {
  const path = url.pathname;
  if (platform === "tiktok") {
    return /^\/@[\w.-]+\/(video|photo)\/\d+/.test(path) || /^(vm|vt)\.tiktok\.com$/i.test(url.hostname);
  }
  return /^\/(p|reel|reels|tv)\/[\w-]+/.test(path);
}

export function oembedEndpoint(platform: SocialPlatform, postUrl: string, env?: Env): string {
  if (platform === "tiktok") {
    return `https://www.tiktok.com/oembed?url=${encodeURIComponent(postUrl)}`;
  }
  const token = instagramToken(env);
  if (!token) throw new OEmbedError("kein-token", "Instagram-Import ist nicht eingerichtet (Meta-App-Token fehlt).");
  return `https://graph.facebook.com/v25.0/instagram_oembed?url=${encodeURIComponent(postUrl)}&omitscript=true&access_token=${encodeURIComponent(token)}`;
}

function creatorHandle(platform: SocialPlatform, data: z.infer<typeof OEmbedSchema>): string | null {
  // TikTok: author_url = https://www.tiktok.com/@handle – der Handle ist eindeutiger als der Anzeigename
  const fromUrl = data.author_url?.match(/\/@([\w.-]+)/)?.[1];
  if (fromUrl) return `@${fromUrl}`;
  const name = data.author_name?.trim();
  if (!name) return null;
  return platform === "instagram" && !name.startsWith("@") && !/\s/.test(name) ? `@${name}` : name;
}

/** Fragt die offizielle oEmbed-Schnittstelle ab und prüft die Antwort mit Zod. */
export async function fetchSocialPost(platform: SocialPlatform, postUrl: string, options: OEmbedOptions = {}): Promise<SocialPost> {
  const url = new URL(postUrl);
  if (!isPostUrl(platform, url)) {
    throw new OEmbedError("nicht-erlaubt", `Bitte den Link zu einem einzelnen ${PLATFORM_LABEL[platform]}-Beitrag einfügen.`);
  }
  const endpoint = oembedEndpoint(platform, postUrl, options.env);
  const fetchImpl = options.fetchImpl ?? fetch;

  let res: Response;
  try {
    res = await fetchImpl(endpoint, {
      headers: { accept: "application/json" },
      redirect: "follow",
      signal: AbortSignal.timeout(options.timeoutMs ?? 8000),
    });
  } catch {
    throw new OEmbedError("netzwerk", `${PLATFORM_LABEL[platform]} ist gerade nicht erreichbar.`);
  }
  if (res.status === 404 || res.status === 400) {
    throw new OEmbedError("nicht-gefunden", `Dieser ${PLATFORM_LABEL[platform]}-Beitrag ist nicht öffentlich oder existiert nicht.`);
  }
  if (!res.ok) {
    throw new OEmbedError("netzwerk", `${PLATFORM_LABEL[platform]} hat mit Fehler ${res.status} geantwortet.`);
  }

  const parsed = OEmbedSchema.safeParse(await res.json().catch(() => null));
  if (!parsed.success) throw new OEmbedError("ungueltig", `Unerwartete Antwort von ${PLATFORM_LABEL[platform]}.`);
  const data = parsed.data;
  const caption = data.title?.trim() || null;

  return {
    platform,
    url: postUrl,
    caption,
    creator: creatorHandle(platform, data),
    creatorUrl: data.author_url ?? null,
    thumbnailUrl: data.thumbnail_url ?? null,
  };
}
