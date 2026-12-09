"use client";

import { useState, type ReactNode } from "react";

/**
 * Bild einer fremden Quelle – wird nur verlinkt, nie heruntergeladen oder über unseren
 * Server geleitet (darum kein next/image). Lädt es nicht, erscheint der Platzhalter.
 */
export function RemoteImage({
  src,
  alt,
  className = "",
  fallback,
}: {
  src?: string;
  alt: string;
  className?: string;
  fallback: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <>{fallback}</>;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- bewusst: Bild nur verlinken, nicht kopieren/optimieren
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
