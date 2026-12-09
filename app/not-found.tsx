import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-8 text-center">
      <p className="label-caps text-ink-2">Nicht gefunden</p>
      <h1 className="mt-2 text-title">Hier ist nichts auf dem Teller.</h1>
      <p className="mt-3 text-[16px] text-ink-2">Das Rezept wurde gelöscht oder der Link ist falsch.</p>
      <Link
        href="/plan"
        className="mt-8 inline-flex h-12 items-center rounded-full bg-ink px-6 text-[16px] font-semibold text-canvas transition hover:bg-white"
      >
        Zum Wochenplan
      </Link>
    </main>
  );
}
