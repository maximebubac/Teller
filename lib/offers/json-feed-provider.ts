import { z } from "zod";
import type { StoreId } from "@/lib/core/stores";
import type { OfferProvider } from "./types";

/**
 * Angebote aus einem JSON-Feed im Teller-Format (siehe OfferSchema), z. B.
 * - eine selbst gepflegte Datei (Prospekt von Hand abgetippt),
 * - der Feed eines lizenzierten Datenanbieters (Partner-API) hinter einem kleinen Umwandler.
 *
 * Bewusst kein Scraper für Händler-Webseiten: deren Nutzungsbedingungen erlauben die
 * automatisierte Übernahme nicht ausdrücklich (siehe docs/rechtliches.md).
 *
 * Konfiguration: OFFER_FEED_URL (https) und optional OFFER_FEED_TOKEN (Bearer).
 */

const FeedSchema = z.union([z.array(z.unknown()), z.object({ offers: z.array(z.unknown()) }).transform((f) => f.offers)]);

export class JsonFeedProvider implements OfferProvider {
  readonly id = "feed";
  readonly label = "Eigener Angebots-Feed";

  constructor(
    private readonly url: string,
    private readonly options: { token?: string; fetchImpl?: typeof fetch; timeoutMs?: number } = {},
  ) {
    if (!/^https:\/\//.test(url)) throw new Error("OFFER_FEED_URL muss mit https:// beginnen.");
  }

  async fetchOffers(plz: string, stores: readonly StoreId[]): Promise<unknown[]> {
    const fetchImpl = this.options.fetchImpl ?? fetch;
    const url = this.url.replace("{plz}", encodeURIComponent(plz));
    let res: Response;
    try {
      res = await fetchImpl(url, {
        headers: {
          accept: "application/json",
          ...(this.options.token ? { authorization: `Bearer ${this.options.token}` } : {}),
        },
        signal: AbortSignal.timeout(this.options.timeoutMs ?? 10_000),
      });
    } catch {
      throw new Error("Der Angebots-Feed ist gerade nicht erreichbar.");
    }
    if (!res.ok) throw new Error(`Angebots-Feed antwortet mit ${res.status}`);
    const parsed = FeedSchema.safeParse(await res.json());
    if (!parsed.success) throw new Error("Angebots-Feed: erwartet ein Array oder { offers: [...] }");
    const wanted = new Set<string>(stores);
    // Nur grob vorfiltern; die genaue Prüfung macht OfferSchema im Dienst.
    return parsed.data.filter((o) => !(o && typeof o === "object" && "store" in o) || wanted.has(String((o as { store: unknown }).store)));
  }
}
