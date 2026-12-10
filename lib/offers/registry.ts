import { JsonFeedProvider } from "./json-feed-provider";
import { MockProvider } from "./mock-provider";
import { OpenPricesProvider } from "./open-prices-provider";
import type { OfferProvider } from "./types";

export const OFFER_PROVIDER_IDS = ["mock", "openprices", "feed"] as const;

/**
 * Verfügbare Angebotsquellen, einzeln abschaltbar über `OFFER_PROVIDERS`
 * (kommagetrennt, Standard: „mock“).
 *   mock        Testdaten im Prospekt-Stil
 *   openprices  Open Prices (Open Food Facts): gemeldete Aktionspreise, offene Lizenz
 *   feed        eigener JSON-Feed (OFFER_FEED_URL), z. B. von einem lizenzierten Anbieter
 */
export function createProviders(env: Record<string, string | undefined> = process.env): OfferProvider[] {
  const enabled = new Set((env.OFFER_PROVIDERS ?? "mock").split(",").map((s) => s.trim()).filter(Boolean));
  const providers: OfferProvider[] = [];
  if (enabled.has("mock")) providers.push(new MockProvider());
  if (enabled.has("openprices")) providers.push(new OpenPricesProvider());
  const feedUrl = env.OFFER_FEED_URL?.trim();
  if (enabled.has("feed") && feedUrl) {
    try {
      providers.push(new JsonFeedProvider(feedUrl, { token: env.OFFER_FEED_TOKEN?.trim() || undefined }));
    } catch (error) {
      // Falsch konfiguriert: App läuft ohne diese Quelle weiter.
      console.warn(`[teller] Angebots-Feed übersprungen: ${error instanceof Error ? error.message : error}`);
    }
  }
  return providers;
}
