"use client";

import { motion } from "framer-motion";

export interface ChipOption<T extends string> {
  value: T;
  label: string;
}

interface ChipGroupProps<T extends string> {
  options: readonly ChipOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Beschriftung für Screenreader */
  label: string;
  /** Eindeutige ID für die gleitende Markierung */
  layoutId: string;
  className?: string;
}

/** Horizontale Chip-Leiste mit gleitender weißer Markierung für die aktive Auswahl. */
export function ChipGroup<T extends string>({ options, value, onChange, label, layoutId, className = "" }: ChipGroupProps<T>) {
  return (
    <div role="group" aria-label={label} className={`no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 ${className}`}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={`relative h-11 shrink-0 rounded-full px-4 text-[15px] font-semibold transition-colors duration-200 ${
              active ? "text-canvas" : "bg-card text-ink hover:bg-line"
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-full bg-ink"
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              />
            )}
            <span className="relative">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
