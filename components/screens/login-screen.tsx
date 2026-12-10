"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { safeNext } from "@/lib/auth/session";
import { PillButton } from "../ui/pill-button";

/** Anmeldung, wenn Teller mit TELLER_PASSWORT geschützt ist. */
export function LoginScreen() {
  const params = useSearchParams();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/anmelden", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ passwort: password }),
      });
      const body = (await res.json().catch(() => null)) as { ok: boolean; message?: string } | null;
      if (!res.ok || !body?.ok) throw new Error(body?.message ?? "Anmelden hat nicht geklappt.");
      // Ganze Seite neu laden, damit die Daten mit Anmeldung geholt werden
      window.location.assign(safeNext(params.get("weiter")));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Anmelden hat nicht geklappt.");
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-dvh flex-col justify-center px-5 pb-16">
      <p className="label-caps text-ink-2">Teller</p>
      <h1 className="mt-1.5 text-title">Anmelden</h1>
      <p className="mt-2 text-[15px] leading-snug text-ink-2">
        Dieses Teller ist mit einem Passwort geschützt. Auf diesem Gerät bleibst du danach 90 Tage angemeldet.
      </p>
      <form onSubmit={submit} className="mt-6 flex flex-col gap-3">
        <label htmlFor="passwort" className="sr-only">
          Passwort
        </label>
        <input
          id="passwort"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Passwort"
          autoFocus
          className="h-12 rounded-[14px] bg-card px-4 text-[17px] text-ink placeholder:text-ink-3 focus:outline-none focus:ring-2 focus:ring-accent"
        />
        <PillButton type="submit" disabled={busy || password.length === 0}>
          {busy ? "Prüfe …" : "Anmelden"}
        </PillButton>
        {error && (
          <p role="alert" className="px-1 text-[14px] text-accent">
            {error}
          </p>
        )}
      </form>
    </main>
  );
}
