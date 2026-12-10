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

  /**
   * „Budget ausschöpfen“: Zielwert als Anteil des Budgets. Darunter zählt jeder fehlende Cent
   * wie Kosten im Sparmodus – so wählt der Planer auch Fleisch, Fisch und teurere Zutaten,
   * statt immer das Billigste. Etwas Luft bleibt für Preisschwankungen im Laden.
   */
  budgetTargetShare: 0.95,

  /** Hauptzutaten-Gruppen für Abwechslung: nicht jeden Tag Rind, auch wenn das Budget es hergibt. */
  proteinGroups: {
    rind: ["rinderhuefte", "gulasch", "hack"],
    schwein: ["schweinefilet", "schnitzel", "bratwurst"],
    gefluegel: ["haehnchen", "haehnchenschenkel", "putenbrust"],
    fisch: ["lachs", "kabeljau", "thunfisch"],
    garnelen: ["garnelen"],
  } as Record<string, readonly string[]>,

  weights: {
    /** Jeder Cent über Budget zählt so viel – Budget ist fast eine harte Grenze */
    overBudgetFactor: 4,
    /** „Ausschöpfen“: jeder Cent unter dem Zielwert */
    underTargetFactor: 1,
    /** „Ausschöpfen“: Kosten zwischen Ziel und Budget zählen nur leicht (Gleichstand → günstiger) */
    costWithinTargetFactor: 0.05,
    /** „Ausschöpfen“: Anteil der Angebotsersparnis als Bonus – gespartes Geld fließt in bessere Gerichte */
    offerSavingsFactor: 0.5,
    /** Bonus je Artikel, der im Angebot gekauft wird (zusätzlich zur Ersparnis selbst) */
    offerBonusCents: 40,
    /** Bonus je Produkt, das in mindestens zwei Rezepten verwendet wird */
    sharedIngredientBonusCents: 30,
    /** Bonus je Rezept, das ihr mit „Schmeckt uns“ bewertet habt */
    likedBonusCents: 150,
    /** Bonus je Produkt, das (ganz oder teilweise) aus dem Vorrat kommt – Reste werden aufgebraucht */
    stockUseBonusCents: 150,
    /** Anteil des Werts angebrochener Packungen, der als Verschwendung zählt */
    wasteFactor: 0.5,
    /** Gleiche Gerichtsart an zwei Folgetagen (2× Pasta hintereinander) */
    adjacentKindPenaltyCents: 400,
    /** Jede weitere Wiederholung einer Gerichtsart über 2× pro Woche */
    repeatedKindPenaltyCents: 200,
    /** Zweites Gericht derselben Hauptzutaten-Gruppe in einer Woche */
    sameProteinPenaltyCents: 150,
    /** Jedes weitere Gericht derselben Gruppe ab dem dritten (zusätzlich) */
    sameProteinExtraPenaltyCents: 400,
    /** Zutat ohne Preis – Kosten unbekannt */
    unmatchedIngredientPenaltyCents: 150,
    /** „Neu planen“ und neue Woche: Rezept stand schon im bisherigen Plan bzw. in den letzten zwei Wochen */
    previousPlanPenaltyCents: 500,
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
