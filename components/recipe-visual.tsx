import { Play } from "lucide-react";
import { RemoteImage } from "./remote-image";

/**
 * Bildflächen für Rezepte. Bilder werden nur verlinkt, nie kopiert; solange keine
 * Bild-URL vorliegt (oder sie nicht lädt), zeigen wir eine ruhige Fläche bzw. Strichzeichnung.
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

/** Vorschau eines Videos: Vorschaubild des Anbieters (falls vorhanden) mit Play-Symbol. */
export function VideoThumb({ tint, imageUrl, className = "" }: { tint?: string; imageUrl?: string; className?: string }) {
  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden ${className}`}
      style={{ backgroundColor: tint ?? "var(--color-line)" }}
    >
      {imageUrl && <RemoteImage src={imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-80" fallback={null} />}
      <Play size={30} strokeWidth={0} fill="currentColor" className="relative text-ink/85 drop-shadow" aria-hidden="true" />
    </div>
  );
}
