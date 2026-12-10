"use client";

import Link from "next/link";
import { CalendarClock, ChevronRight } from "lucide-react";
import { STORE_LABEL } from "@/lib/core/stores";
import { useTeller } from "./teller-provider";
import { Card } from "./ui/card";

/** Erinnerung „Neue Woche – Angebote übernehmen“, sobald die übernommenen Angebote abgelaufen sind. */
export function ImportReminder({ className = "" }: { className?: string }) {
  const { importsDue } = useTeller();
  if (importsDue.length === 0) return null;
  const names = importsDue.map((s) => STORE_LABEL[s]).join(", ");
  return (
    <Link href={`/angebote/uebernehmen?laden=${importsDue[0]}`} className={`block ${className}`}>
      <Card className="flex items-center gap-4 p-4 pr-3 transition hover:bg-line">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-tile bg-accent-soft text-accent">
          <CalendarClock size={20} strokeWidth={1.8} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-semibold leading-snug">Neue Angebote übernehmen</span>
          <span className="block text-[14px] text-ink-2">{names}: die Angebote dieser Woche fehlen noch</span>
        </span>
        <ChevronRight size={18} strokeWidth={1.8} className="shrink-0 text-ink-3" aria-hidden="true" />
      </Card>
    </Link>
  );
}
