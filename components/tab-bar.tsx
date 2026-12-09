"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Compass, ShoppingCart, Tag, type LucideIcon } from "lucide-react";

const TABS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/plan", label: "Plan", icon: CalendarDays },
  { href: "/angebote", label: "Angebote", icon: Tag },
  { href: "/entdecken", label: "Entdecken", icon: Compass },
  { href: "/liste", label: "Liste", icon: ShoppingCart },
];

/** Untere Tab-Leiste. Auf Detail- und Einstellungsseiten ausgeblendet. */
export function TabBar() {
  const pathname = usePathname();
  if (!TABS.some((t) => pathname.startsWith(t.href))) return null;

  return (
    <nav
      aria-label="Hauptnavigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-canvas/85 backdrop-blur-xl backdrop-saturate-150"
    >
      <ul className="mx-auto flex max-w-[480px] pb-[env(safe-area-inset-bottom)]">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = pathname.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex h-[72px] flex-col items-center justify-center gap-1 text-[12px] font-medium transition-colors duration-200 ${
                  active ? "text-accent" : "text-ink-2 hover:text-ink"
                }`}
              >
                <Icon size={24} strokeWidth={1.8} aria-hidden="true" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
