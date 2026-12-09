/** Unterstützte Supermärkte. Reihenfolge = Standard-Reihenfolge in der UI. */
export const STORE_IDS = ["rewe", "lidl", "aldi", "edeka", "penny", "kaufland"] as const;
export type StoreId = (typeof STORE_IDS)[number];

export const STORE_LABEL: Record<StoreId, string> = {
  rewe: "REWE",
  lidl: "Lidl",
  aldi: "Aldi",
  edeka: "Edeka",
  penny: "Penny",
  kaufland: "Kaufland",
};

export function isStoreId(value: string): value is StoreId {
  return (STORE_IDS as readonly string[]).includes(value);
}

/** Einkaufsmodus: günstigste Kombination oder genau ein Laden. */
export type ShoppingMode = "alle" | StoreId;
