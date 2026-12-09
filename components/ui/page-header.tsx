import type { ReactNode } from "react";

export function PageHeader({ label, title, action }: { label: ReactNode; title: string; action?: ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-4 pt-[calc(env(safe-area-inset-top)+44px)] pb-6">
      <div className="min-w-0">
        <p className="label-caps text-ink-2">{label}</p>
        <h1 className="mt-1.5 text-title">{title}</h1>
      </div>
      {action}
    </header>
  );
}

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="mb-3.5 flex items-center justify-between gap-4">
      <h2 className="text-section">{title}</h2>
      {action}
    </div>
  );
}
