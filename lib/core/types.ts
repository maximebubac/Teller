import type { StoreId } from "./stores";

/** Basiseinheit, in der Mengen intern gerechnet werden. */
export type BaseUnit = "g" | "ml" | "stk";

/** Gänge im Markt – Reihenfolge entspricht einem typischen Laufweg. */
export const AISLES = [
  { id: "obst-gemuese", label: "Obst & Gemüse" },
  { id: "brot", label: "Brot & Backwaren" },
  { id: "kuehlregal", label: "Kühlregal" },
  { id: "fleisch-fisch", label: "Fleisch & Fisch" },
  { id: "trockenware", label: "Trockenware" },
  { id: "konserven", label: "Konserven" },
  { id: "saucen-gewuerze", label: "Saucen & Gewürze" },
  { id: "tiefkuehl", label: "Tiefkühl" },
] as const;
export type AisleId = (typeof AISLES)[number]["id"];

export const AISLE_ORDER: Record<AisleId, number> = Object.fromEntries(
  AISLES.map((a, i) => [a.id, i]),
) as Record<AisleId, number>;

export const AISLE_LABEL: Record<AisleId, string> = Object.fromEntries(
  AISLES.map((a) => [a.id, a.label]),
) as Record<AisleId, string>;

export type PriceSource = "startwert" | "angebot" | "kassenbon" | "korrektur";

export interface StorePrice {
  /** Normalpreis pro Packung in Cent. */
  regularCents: number;
  /** Aktueller Angebotspreis in Cent (für `offerPack`, sonst für die Katalogpackung). */
  offerCents?: number;
  /** Angebot in anderer Packungsgröße als im Katalog (z. B. 600 g statt 1 kg). */
  offerPack?: { amount: number; label: string };
  /** Angebot, aus dem `offerCents` stammt */
  offerId?: string;
  /** true = Normalpreis ist geschätzt (kein gesehener Laden- oder Angebotspreis). */
  estimated?: boolean;
  /** Herkunft des Normalpreises, z. B. „Teller-Richtwert“ oder „Altpreis aus Lidl-Prospekt“ */
  source?: PriceSource;
  sourceLabel?: string;
  /** YYYY-MM-DD */
  observedAt?: string;
}

/** Katalogeintrag ohne Preise */
export interface CatalogProduct {
  id: string;
  name: string;
  aisle: AisleId;
  pack: {
    amount: number;
    unit: BaseUnit;
    /** z. B. „1 kg“, „400 g“, „1 Stück“ */
    label: string;
    /** Zählwort für Mehrfach-Packungen, z. B. ["Dose", "Dosen"] */
    noun?: readonly [string, string];
  };
}

/** Katalogeintrag mit den aktuell gültigen Preisen je Laden */
export interface Product extends CatalogProduct {
  prices: Partial<Record<StoreId, StorePrice>>;
}

export interface Ingredient {
  /** Angezeigte Menge (null = „nach Geschmack“) */
  amount: number | null;
  /** Angezeigte Einheit, z. B. „g“, „EL“, „“ */
  unit: string;
  name: string;
  /** Verknüpftes Produkt; fehlt bei Basis-Vorrat */
  productId?: string;
  /** Benötigte Menge in der Basiseinheit des Produkts */
  baseQty: number;
  /** Basis-Vorrat (Salz, Öl, Gewürze) – wird nicht eingekauft */
  pantry?: boolean;
  /** Obere Menge bei Spannen („2–3 Zehen“) */
  amountMax?: number | null;
  /** Zusatz wie „fein gehackt“ */
  note?: string;
  /** Originalzeile aus der Quelle (bei importierten Rezepten) */
  raw?: string;
  /** Sicherheit der Produkt-Zuordnung 0…1 */
  matchConfidence?: number;
  /** Menge war nicht angegeben oder nicht umrechenbar und wurde geschätzt */
  qtyEstimated?: boolean;
  /** Menge stand nicht in der Quelle – Vorschlag der KI, bis der Nutzer sie bestätigt */
  qtySuggested?: boolean;
}

export type Diet = "vegetarisch" | "vegan";
export type RecipeStatus = "vollstaendig" | "unvollstaendig";
/** Woher ein Rezept stammt. „ki“ = von der KI vorgeschlagen, „teller“ = mitgelieferte Teller-Sammlung (beide ohne Link, `source.url` leer). */
export type RecipeSourceKind = "web" | "tiktok" | "instagram" | "ki" | "teller";
/** Quellen, die per Link importiert werden können */
export type LinkSourceKind = Exclude<RecipeSourceKind, "ki" | "teller">;

export interface Recipe {
  id: string;
  title: string;
  /** Kurzform für enge Stellen, z. B. „Teriyaki-Bowl“ */
  shortTitle: string;
  minutes: number;
  servings: number;
  diet: Diet[];
  /** Grobe Gerichtsart für Abwechslung (nicht 2× Pasta hintereinander) */
  kind: string;
  source: {
    kind: RecipeSourceKind;
    name: string;
    url: string;
    creator?: string;
    views?: number;
    /** Ersatztext statt Aufrufen, z. B. „Top bewertet“ */
    badge?: string;
  };
  /** Gedämpfte Vorschaufarbe, solange kein Thumbnail geladen ist */
  tint?: string;
  /** Bild-URL der Quelle – wird nur verlinkt, nie kopiert */
  imageUrl?: string;
  /** Importiert (true) oder mitgeliefertes Beispielrezept */
  imported?: boolean;
  /** „unvollständig“, wenn Zutaten oder Schritte fehlen */
  status?: RecipeStatus;
  viral?: boolean;
  /** Beschreibung des TikTok-/Instagram-Beitrags, aus der das Rezept gelesen wurde; bei KI-Vorschlägen die Begründung */
  caption?: string;
  ingredients: Ingredient[];
  steps: string[];
}
