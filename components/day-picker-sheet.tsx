"use client";

import { DAY_SHORT } from "@/lib/core/dates";
import { useTeller } from "./teller-provider";
import { Sheet } from "./ui/sheet";

/** „Welchen Tag ersetzen?“ – setzt ein Rezept auf einen Tag des aktuellen Plans. */
export function DayPickerSheet({
  recipeId,
  open,
  onClose,
  onPicked,
}: {
  recipeId: string | null;
  open: boolean;
  onClose: () => void;
  onPicked?: (dayIndex: number) => void;
}) {
  const { days, dispatch } = useTeller();
  const pick = (dayIndex: number) => {
    if (!recipeId) return;
    dispatch({ type: "setDay", dayIndex, recipeId });
    onClose();
    onPicked?.(dayIndex);
  };
  return (
    <Sheet open={open} onClose={onClose} title="Welchen Tag ersetzen?">
      <ul className="divide-y divide-line overflow-hidden rounded-[18px] bg-line/40">
        {days.map(({ dayIndex, recipe }) => (
          <li key={dayIndex}>
            <button
              type="button"
              onClick={() => pick(dayIndex)}
              className="flex min-h-[52px] w-full items-center gap-4 px-4 text-left transition-colors hover:bg-line"
            >
              <span className="w-7 text-[15px] font-semibold text-ink-2">{DAY_SHORT[dayIndex]}</span>
              <span className="truncate text-[16px]">{recipe.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
