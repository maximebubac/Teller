import type { HTMLAttributes } from "react";

export function Card({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`rounded-card bg-card ${className}`} {...props} />;
}

/** Karte mit Listenzeilen, getrennt durch 1-px-Linien. */
export function ListCard({ className = "", ...props }: HTMLAttributes<HTMLUListElement>) {
  return <ul className={`divide-y divide-line overflow-hidden rounded-card bg-card ${className}`} {...props} />;
}
