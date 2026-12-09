"use client";

import { Minus, Plus } from "lucide-react";

interface StepperProps {
  label: string;
  valueText: string;
  onDecrement: () => void;
  onIncrement: () => void;
  canDecrement: boolean;
  canIncrement: boolean;
}

export function Stepper({ label, valueText, onDecrement, onIncrement, canDecrement, canIncrement }: StepperProps) {
  const btn =
    "inline-flex size-11 items-center justify-center rounded-full bg-line text-ink transition-colors duration-200 hover:bg-raised disabled:opacity-30";
  return (
    <div className="flex items-center gap-3" role="group" aria-label={label}>
      <button type="button" className={btn} onClick={onDecrement} disabled={!canDecrement} aria-label={`${label} verringern`}>
        <Minus size={18} strokeWidth={1.8} aria-hidden="true" />
      </button>
      <output aria-live="polite" className="w-16 text-center text-[17px] font-semibold tabular-nums">
        {valueText}
      </output>
      <button type="button" className={btn} onClick={onIncrement} disabled={!canIncrement} aria-label={`${label} erhöhen`}>
        <Plus size={18} strokeWidth={1.8} aria-hidden="true" />
      </button>
    </div>
  );
}
