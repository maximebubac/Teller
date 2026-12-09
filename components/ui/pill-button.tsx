import type { ButtonHTMLAttributes } from "react";

type Variant = "accent" | "light" | "quiet";

const variants: Record<Variant, string> = {
  accent: "bg-accent text-canvas hover:brightness-110",
  light: "bg-ink text-canvas hover:bg-white",
  quiet: "bg-card text-ink hover:bg-line",
};

export function PillButton({
  variant = "accent",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center rounded-full px-5 text-[16px] font-semibold transition duration-200 disabled:opacity-40 ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
