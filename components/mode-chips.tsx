"use client";

import { STORE_LABEL, type ShoppingMode } from "@/lib/core/stores";
import { useTeller } from "./teller-provider";
import { ChipGroup } from "./ui/chip-group";

export function modeDescription(mode: ShoppingMode): string {
  return mode === "alle" ? "günstigste Kombi" : `nur ${STORE_LABEL[mode]}`;
}

/** „Einkaufen bei: Alle · REWE · Lidl …“ – schaltet den Einkaufsmodus der ganzen App. */
export function ModeChips({ layoutId }: { layoutId: string }) {
  const { state, dispatch } = useTeller();
  const options = [
    { value: "alle" as ShoppingMode, label: "Alle" },
    ...state.settings.favoriteStores.map((s) => ({ value: s as ShoppingMode, label: STORE_LABEL[s] })),
  ];
  return (
    <ChipGroup
      label="Einkaufen bei"
      layoutId={layoutId}
      options={options}
      value={state.settings.mode}
      onChange={(mode) => dispatch({ type: "setMode", mode })}
    />
  );
}
