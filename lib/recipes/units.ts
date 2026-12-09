const PLURAL: Record<string, string> = {
  Zehe: "Zehen", Dose: "Dosen", Scheibe: "Scheiben", Stange: "Stangen", Tasse: "Tassen",
  Packung: "Packungen", Prise: "Prisen", Flasche: "Flaschen", Knolle: "Knollen", Zweig: "Zweige",
  Blatt: "Blätter", Glas: "Gläser", Kopf: "Köpfe",
};

/** „Zehe“ → „Zehen“ bei Mengen über 1. Abkürzungen (g, EL …) bleiben unverändert. */
export function unitLabel(unit: string, amount: number | null): string {
  if (!unit) return "";
  return amount !== null && amount > 1 ? (PLURAL[unit] ?? unit) : unit;
}

export const WEIGHT_TO_G: Record<string, number> = { g: 1, kg: 1000, mg: 0.001, oz: 28.35, lb: 453.6 };
export const VOLUME_TO_ML: Record<string, number> = {
  ml: 1, cl: 10, dl: 100, l: 1000, EL: 15, TL: 5, Tasse: 240, Msp: 0.5, Prise: 0.5,
  Tropfen: 0.05, Spritzer: 2, Schuss: 20,
};
/** Gebinde-Einheiten: „1 Dose Kidneybohnen“ = eine Packung des Produkts */
export const CONTAINER_UNITS = new Set(["Dose", "Packung", "Päckchen", "Glas", "Flasche", "Becher"]);
