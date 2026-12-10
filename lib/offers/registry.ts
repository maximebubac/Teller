import { MockProvider } from "./mock-provider";
import type { OfferProvider } from "./types";

/**
 * Verfügbare Angebotsquellen. Jede ist einzeln abschaltbar über
 * `OFFER_PROVIDERS` (kommagetrennt, Standard: „mock“).
 */
export function createProviders(env: Record<string, string | undefined> = process.env): OfferProvider[] {
  const enabled = new Set((env.OFFER_PROVIDERS ?? "mock").split(",").map((s) => s.trim()).filter(Boolean));
  const all: OfferProvider[] = [new MockProvider()];
  return all.filter((p) => enabled.has(p.id));
}
