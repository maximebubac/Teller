/**
 * Stellschrauben des Planers. Alle Gewichte sind in Cent ausgedrückt, damit sie mit
 * echten Kosten vergleichbar sind: „ein Angebot mehr ist uns 40 ct wert“.
 */
export const plannerConfig = {
  /** Maximal genutzte Läden im Modus „Alle“. */
  maxStores: 2,
  /**
   * Aufschlag je zusätzlichem Laden (Weg, Zeit). Ein zweiter Laden lohnt sich erst,
   * wenn er mehr als diesen Betrag spart.
   */
  extraStorePenaltyCents: 150,
  /** Strafwert für jeden Artikel, den die Ladenkombination nicht führt. */
  missingItemPenaltyCents: 10_000,

  weights: {
    /** Jeder Cent über Budget zählt so viel – Budget ist fast eine harte Grenze */
    overBudgetFactor: 4,
    /** Bonus je Artikel, der im Angebot gekauft wird (zusätzlich zur Ersparnis selbst) */
    offerBonusCents: 40,
    /** Bonus je Produkt, das in mindestens zwei Rezepten verwendet wird */
    sharedIngredientBonusCents: 30,
    /** Anteil des Werts angebrochener Packungen, der als Verschwendung zählt */
    wasteFactor: 0.5,
    /** Gleiche Gerichtsart an zwei Folgetagen (2× Pasta hintereinander) */
    adjacentKindPenaltyCents: 400,
    /** Jede weitere Wiederholung einer Gerichtsart über 2× pro Woche */
    repeatedKindPenaltyCents: 200,
    /** Zutat ohne Preis – Kosten unbekannt */
    unmatchedIngredientPenaltyCents: 150,
    /** „Neu planen“: Rezept stand schon im bisherigen Plan */
    previousPlanPenaltyCents: 250,
    /** „Günstiger“: jeder geänderte Tag kostet etwas, damit nur nötige Tage getauscht werden */
    changePenaltyCents: 120,
  },

  search: {
    /** Zufällige Greedy-Starts; der beste nach lokaler Verbesserung gewinnt */
    restarts: 6,
    /** Greedy wählt zufällig unter den besten k Kandidaten */
    greedyTopK: 3,
    /** Obergrenze für Verbesserungsrunden */
    maxImprovementRounds: 8,
  },
};

export type PlannerConfig = typeof plannerConfig;
export type PlannerWeights = PlannerConfig["weights"];
