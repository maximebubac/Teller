"use client";

import { motion } from "framer-motion";
import { AnimatedNumber } from "./animated-euro";

const SIZE = 108;
const STROKE = 11;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Ring mit Anteil des verplanten Budgets. Über 100 % bleibt er voll. */
export function BudgetRing({ ratio }: { ratio: number }) {
  const clamped = Math.min(1, Math.max(0, ratio));
  const over = ratio > 1;
  // Über Budget zählt der Überhang („14 % über Budget“), sonst der verplante Anteil
  const percent = over ? Math.round((ratio - 1) * 100) : Math.round(ratio * 100);
  return (
    <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className="-rotate-90" aria-hidden="true">
        <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" stroke="var(--color-line)" strokeWidth={STROKE} />
        <motion.circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          initial={false}
          animate={{ strokeDashoffset: CIRCUMFERENCE * (1 - clamped) }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[20px] font-semibold tracking-tight">
          <AnimatedNumber value={percent} format={(v) => `${over ? "+" : ""}${v} %`} />
        </span>
        <span className="text-[12px] text-ink-2">{over ? "über Budget" : "verplant"}</span>
      </div>
    </div>
  );
}
