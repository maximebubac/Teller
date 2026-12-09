/**
 * Stellschrauben des Planers. Etappe 4 ergänzt hier die Gewichte der Bewertungsfunktion
 * (Budget, Angebote, geteilte Zutaten, Abwechslung).
 */
export const plannerConfig = {
  /** Maximal genutzte Läden im Modus „Alle“. */
  maxStores: 2,
  /**
   * Aufschlag je zusätzlichem Laden beim Vergleich von Kombinationen (Weg, Zeit).
   * Ein zweiter Laden lohnt sich erst, wenn er mehr als diesen Betrag spart.
   */
  extraStorePenaltyCents: 150,
  /** Strafwert für jeden Artikel, den die Ladenkombination nicht führt. */
  missingItemPenaltyCents: 10_000,
} as const;

export type PlannerConfig = typeof plannerConfig;
