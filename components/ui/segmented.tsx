"use client";

import { motion } from "framer-motion";

interface SegmentedProps<T extends string> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  layoutId: string;
}

/** iOS-Segment-Control mit gleitendem Daumen. */
export function Segmented<T extends string>({ options, value, onChange, label, layoutId }: SegmentedProps<T>) {
  return (
    <div role="tablist" aria-label={label} className="flex rounded-[16px] bg-card p-1">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={`relative h-11 flex-1 rounded-[12px] text-[16px] font-semibold transition-colors duration-200 ${
              active ? "text-ink" : "text-ink-2"
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-[12px] bg-raised"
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
