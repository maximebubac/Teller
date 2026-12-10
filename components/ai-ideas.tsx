"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Loader2, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { AiSuggestion } from "@/lib/ai/suggestions";
import { formatEuro } from "@/lib/core/format";
import type { Recipe } from "@/lib/core/types";
import { isApproximate } from "@/lib/planner/evaluate";
import { useTeller } from "./teller-provider";

interface Preview {
  suggestion: AiSuggestion;
  recipe: Recipe;
}

type Status =
  | { kind: "leer" }
  | { kind: "laedt" }
  | { kind: "fertig"; previews: Preview[]; offerCount: number }
  | { kind: "fehler"; message: string };

/** „Ideen zu den Angeboten“: Claude schlägt 5 Rezepte vor, die zu den Angeboten der Woche passen. */
export function AiIdeas() {
  const router = useRouter();
  const { aiAvailable, state, priceOf } = useTeller();
  const [status, setStatus] = useState<Status>({ kind: "leer" });
  const [saving, setSaving] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  if (!aiAvailable) {
    return (
      <section className="mt-8 rounded-card bg-card px-5 py-4">
        <h2 className="flex items-center gap-2 text-[17px] font-semibold">
          <Sparkles size={17} strokeWidth={1.8} className="text-ink-3" aria-hidden="true" />
          Ideen zu den Angeboten
        </h2>
        <p className="mt-1 text-[14px] text-ink-2">
          Mit einem Claude-Schlüssel schlägt Teller dir hier 5 Rezepte vor, die zu den Angeboten der Woche passen.
        </p>
      </section>
    );
  }

  const { persons, diet, exclusions, favoriteStores } = state.settings;

  const suggest = async () => {
    setStatus({ kind: "laedt" });
    setSaveError(null);
    try {
      const res = await fetch("/api/recipes/vorschlaege", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "vorschlagen", persons, diet, exclusions, stores: favoriteStores }),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok: true; previews: Preview[]; offerCount: number }
        | { ok: false; message: string }
        | null;
      if (!data || !data.ok) {
        setStatus({ kind: "fehler", message: data?.message ?? "Das hat nicht geklappt. Bitte erneut versuchen." });
        return;
      }
      setStatus({ kind: "fertig", previews: data.previews, offerCount: data.offerCount });
    } catch {
      setStatus({ kind: "fehler", message: "Keine Verbindung zum Server." });
    }
  };

  const adopt = async (preview: Preview) => {
    setSaving(preview.recipe.id);
    setSaveError(null);
    try {
      const res = await fetch("/api/recipes/vorschlaege", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "uebernehmen", suggestion: preview.suggestion }),
      });
      const data = (await res.json().catch(() => null)) as { ok: true; id: string; existing: boolean } | { ok: false } | null;
      if (!data || !data.ok) throw new Error(String(res.status));
      router.push(`/rezepte/${data.id}${data.existing ? "" : "?neu=1"}`);
      router.refresh();
    } catch {
      setSaveError("Übernehmen hat nicht geklappt. Bitte erneut versuchen.");
      setSaving(null);
    }
  };

  const busy = status.kind === "laedt";

  return (
    <section className="mt-8" aria-busy={busy}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-section">Ideen zu den Angeboten</h2>
        {status.kind === "fertig" && (
          <button type="button" onClick={suggest} className="min-h-11 text-[15px] text-ink-2 transition-colors hover:text-ink">
            Neue Ideen
          </button>
        )}
      </div>

      {status.kind !== "fertig" && (
        <div className="rounded-card bg-card px-5 py-4">
          <p className="text-[15px] text-ink-2">
            Claude schlägt 5 Abendessen vor, die die Angebote deiner Läden nutzen – passend zu {persons}{" "}
            {persons === 1 ? "Person" : "Personen"}
            {diet !== "alles" ? `, ${diet}` : ""}
            {exclusions.length > 0 ? ` und ohne ${exclusions.join(", ")}` : ""}.
          </p>
          <button
            type="button"
            onClick={suggest}
            disabled={busy}
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-ink px-5 text-[16px] font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-70"
          >
            {busy ? (
              <Loader2 size={16} strokeWidth={2} className="animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles size={16} strokeWidth={1.8} aria-hidden="true" />
            )}
            {busy ? "Claude stellt Rezepte zusammen …" : "5 Rezepte vorschlagen"}
          </button>
          <p aria-live="polite" className={`mt-2 min-h-5 text-[13px] ${status.kind === "fehler" ? "text-accent" : "text-ink-3"}`}>
            {status.kind === "fehler" ? status.message : busy ? "Das dauert etwa eine halbe Minute." : ""}
          </p>
        </div>
      )}

      <AnimatePresence initial={false}>
        {status.kind === "fertig" && (
          <motion.ul
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col gap-3"
            aria-label="KI-Vorschläge"
          >
            {status.previews.map((preview) => {
              const { recipe, suggestion } = preview;
              const pricing = priceOf(recipe);
              const meta = [`${recipe.minutes} Min`, recipe.diet.includes("vegan") ? "vegan" : recipe.diet.includes("vegetarisch") ? "vegetarisch" : null]
                .filter(Boolean)
                .join(" · ");
              return (
                <li key={recipe.id} className="rounded-card bg-card px-5 py-4">
                  <h3 className="text-[17px] leading-snug font-semibold">{recipe.title}</h3>
                  {suggestion.teaser && <p className="mt-1 text-[14px] leading-snug text-ink-2">{suggestion.teaser}</p>}
                  <p className="mt-2 text-[14px] text-ink-2">
                    {meta} ·{" "}
                    <span className="font-semibold text-ink tabular-nums">
                      {isApproximate(pricing) ? "≈ " : ""}
                      {formatEuro(pricing.perPortionCents)} / Portion
                    </span>
                    {pricing.offerCount > 0 && <span className="text-save"> · {pricing.offerCount} im Angebot</span>}
                  </p>
                  <button
                    type="button"
                    onClick={() => adopt(preview)}
                    disabled={saving !== null}
                    className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-line px-5 text-[15px] font-semibold transition hover:bg-raised disabled:opacity-60"
                  >
                    {saving === recipe.id && <Loader2 size={15} strokeWidth={2} className="animate-spin" aria-hidden="true" />}
                    Übernehmen
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
      {saveError && (
        <p role="alert" className="mt-2 px-1 text-[13px] text-accent">
          {saveError}
        </p>
      )}
      {status.kind === "fertig" && (
        <p className="mt-2 px-1 text-[13px] text-ink-3">
          Von der KI erdacht{status.offerCount > 0 ? ` auf Basis von ${status.offerCount} Angeboten` : ""} – Mengen und Zeiten bitte
          prüfen. Übernommene Rezepte landen in „Meine Rezepte“.
        </p>
      )}
    </section>
  );
}
