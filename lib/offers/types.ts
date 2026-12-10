import { z } from "zod";
import { AISLES } from "@/lib/core/types";
import { STORE_IDS, type StoreId } from "@/lib/core/stores";

/** Prospekt-Kategorien: Gänge im Markt plus Non-Food, das nie zu Zutaten passt. */
export const OFFER_CATEGORIES = [...AISLES.map((a) => a.id), "getraenke", "drogerie", "haushalt", "sonstiges"] as const;
export type OfferCategory = (typeof OFFER_CATEGORIES)[number];
export const NON_FOOD: ReadonlySet<OfferCategory> = new Set(["drogerie", "haushalt"]);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Datum als JJJJ-MM-TT");

/**
 * Einheitliches Angebots-Schema aller Quellen – jede Quelle wird damit validiert,
 * bevor etwas in die Datenbank kommt. Preise in Cent.
 */
export const OfferSchema = z
  .object({
    /** Stabil je Quelle, z. B. „mock-lidl-haehnchen“ */
    id: z.string().min(1).max(200),
    store: z.enum(STORE_IDS),
    name: z.string().trim().min(2).max(200),
    brand: z.string().trim().max(100).optional(),
    priceCents: z.number().int().positive().max(100_000),
    oldPriceCents: z.number().int().positive().max(100_000).optional(),
    /** Packungsinhalt, z. B. 500 + „g“ */
    quantity: z.number().positive().max(100_000),
    unit: z.enum(["g", "kg", "ml", "l", "stk"]),
    /** Grundpreis in Cent je kg, l oder Stück – wird berechnet, falls die Quelle ihn nicht liefert */
    unitPriceCents: z.number().int().positive().optional(),
    validFrom: isoDate,
    validTo: isoDate,
    category: z.enum(OFFER_CATEGORIES).catch("sonstiges"),
    imageUrl: z.url({ protocol: /^https?$/ }).optional(),
    /** Name der Quelle, z. B. „Testdaten“ oder „Händler-Prospekt“ */
    source: z.string().min(1).max(100),
    sourceUrl: z.url({ protocol: /^https?$/ }).optional(),
  })
  .refine((o) => o.validFrom <= o.validTo, { message: "gültig-bis liegt vor gültig-ab", path: ["validTo"] })
  .refine((o) => o.oldPriceCents === undefined || o.oldPriceCents > o.priceCents, {
    message: "Altpreis muss über dem Angebotspreis liegen",
    path: ["oldPriceCents"],
  });

export type Offer = z.infer<typeof OfferSchema>;

/** Rohdaten einer Quelle – erst nach `OfferSchema.safeParse` vertrauenswürdig. */
export interface OfferProvider {
  readonly id: string;
  /** Anzeigename, z. B. „Testdaten“ */
  readonly label: string;
  fetchOffers(plz: string, stores: readonly StoreId[]): Promise<unknown[]>;
}

export type MatchStatus = "auto" | "vorschlag" | "bestaetigt" | "abgelehnt" | "keins";

/** Angebot nach Zuordnung zu einem Katalogprodukt */
export interface MatchedOffer extends Offer {
  provider: string;
  productId: string | null;
  confidence: number;
  matchStatus: MatchStatus;
}

/** Zählt für Preise und Planung (sichere oder bestätigte Zuordnung) */
export function isUsable(offer: Pick<MatchedOffer, "matchStatus" | "productId">): boolean {
  return offer.productId !== null && (offer.matchStatus === "auto" || offer.matchStatus === "bestaetigt");
}

/** Menge in Basiseinheit (g, ml, stk) */
export function baseQuantity(offer: Pick<Offer, "quantity" | "unit">): { amount: number; unit: "g" | "ml" | "stk" } {
  switch (offer.unit) {
    case "kg":
      return { amount: offer.quantity * 1000, unit: "g" };
    case "l":
      return { amount: offer.quantity * 1000, unit: "ml" };
    default:
      return { amount: offer.quantity, unit: offer.unit };
  }
}

/** Grundpreis in Cent je kg / l / Stück */
export function unitPriceCents(offer: Pick<Offer, "quantity" | "unit" | "priceCents" | "unitPriceCents">): number {
  if (offer.unitPriceCents) return offer.unitPriceCents;
  const { amount, unit } = baseQuantity(offer);
  return Math.round((offer.priceCents / amount) * (unit === "stk" ? 1 : 1000));
}
