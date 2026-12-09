import { Play } from "lucide-react";

/**
 * Bildfläche für Rezepte. Bilder werden nur verlinkt, nie kopiert; solange keine
 * Bild-URL vorliegt, zeigen wir eine ruhige Strichzeichnung.
 * TODO(Etappe 2): Bild-URL aus dem JSON-LD-Import anzeigen (mit next/image remotePatterns).
 */
export function BowlIllustration({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 110" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M12 58h136c0 26-30 44-68 44S12 84 12 58Z" strokeLinejoin="round" />
      <circle cx="50" cy="44" r="13" />
      <circle cx="80" cy="38" r="16" />
      <circle cx="110" cy="44" r="13" />
      <path d="M58 22c-3-4 3-7 0-11M80 16c-3-4 3-7 0-11M102 22c-3-4 3-7 0-11" strokeLinecap="round" />
    </svg>
  );
}

export function VideoThumb({ tint, className = "" }: { tint?: string; className?: string }) {
  return (
    <div className={`flex items-center justify-center ${className}`} style={{ backgroundColor: tint ?? "var(--color-line)" }}>
      <Play size={30} strokeWidth={0} fill="currentColor" className="text-ink/85" aria-hidden="true" />
    </div>
  );
}
