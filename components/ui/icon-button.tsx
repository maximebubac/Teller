import Link from "next/link";
import type { LucideIcon } from "lucide-react";

const base =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink transition-colors duration-200";

type Props = { icon: LucideIcon; label: string; className?: string } & (
  | { href: string; onClick?: never }
  | { href?: never; onClick: () => void }
);

export function IconButton({ icon: Icon, label, className = "", href, onClick }: Props) {
  const tone = /\bbg-/.test(className) ? "" : "bg-card hover:bg-line";
  const content = <Icon size={20} strokeWidth={1.8} aria-hidden="true" />;
  if (href) {
    return (
      <Link href={href} aria-label={label} className={`${base} ${tone} ${className}`}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" aria-label={label} onClick={onClick} className={`${base} ${tone} ${className}`}>
      {content}
    </button>
  );
}
