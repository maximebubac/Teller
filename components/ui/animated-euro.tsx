"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { useEffect } from "react";
import { formatEuro, formatEuroCompact } from "@/lib/core/format";

interface AnimatedNumberProps {
  value: number;
  format: (value: number) => string;
  className?: string;
}

/** Zahl, die bei Änderungen weich zum neuen Wert zählt (300 ms, ease-out). */
export function AnimatedNumber({ value, format, className }: AnimatedNumberProps) {
  const reduce = useReducedMotion();
  const motionValue = useMotionValue(value);
  const text = useTransform(motionValue, (v) => format(Math.round(v)));

  useEffect(() => {
    if (reduce) {
      motionValue.set(value);
      return;
    }
    const controls = animate(motionValue, value, { duration: 0.3, ease: [0.22, 1, 0.36, 1] });
    return () => controls.stop();
  }, [value, reduce, motionValue]);

  return <motion.span className={`tabular-nums ${className ?? ""}`}>{text}</motion.span>;
}

export function AnimatedEuro({
  cents,
  approx = false,
  compact = false,
  className,
}: {
  cents: number;
  approx?: boolean;
  compact?: boolean;
  className?: string;
}) {
  return (
    <span className={className}>
      {approx && (
        <span className="font-normal text-ink-3" title="Preis geschätzt">
          ≈<span className="sr-only">geschätzt</span>{" "}
        </span>
      )}
      <AnimatedNumber value={cents} format={compact ? formatEuroCompact : formatEuro} />
    </span>
  );
}
