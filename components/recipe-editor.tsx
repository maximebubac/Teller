"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import type { Recipe } from "@/lib/core/types";
import { ingredientLine, RecipeEditSchema, splitLines } from "@/lib/recipes/edit";
import { Sheet } from "./ui/sheet";

type Busy = null | "speichern" | "auslesen";

async function patchRecipe(id: string, body: unknown): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const res = await fetch(`/api/recipes/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as { ok: boolean; message?: string } | null;
    if (!res.ok || !data?.ok) return { ok: false, message: data?.message ?? "Speichern hat nicht geklappt." };
    return { ok: true };
  } catch {
    return { ok: false, message: "Keine Verbindung zum Server." };
  }
}

/** Rezept ergänzen: fehlende Zutaten/Schritte eintragen oder die Video-Beschreibung (neu) auslesen lassen. */
export function RecipeEditor({
  recipe,
  open,
  onClose,
  aiAvailable,
}: {
  recipe: Recipe;
  open: boolean;
  onClose: () => void;
  aiAvailable: boolean;
}) {
  const router = useRouter();
  const social = recipe.source.kind === "tiktok" || recipe.source.kind === "instagram";
  const [title, setTitle] = useState(recipe.title);
  const [servings, setServings] = useState(String(recipe.servings));
  const [minutes, setMinutes] = useState(recipe.minutes ? String(recipe.minutes) : "");
  const [ingredients, setIngredients] = useState(recipe.ingredients.map(ingredientLine).join("\n"));
  const [steps, setSteps] = useState(recipe.steps.join("\n"));
  const [caption, setCaption] = useState(recipe.caption ?? "");
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);

  const done = () => {
    setBusy(null);
    onClose();
    router.refresh();
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const edit = RecipeEditSchema.safeParse({
      title,
      servings: Number(servings.replace(",", ".")),
      minutes: minutes.trim() ? Math.round(Number(minutes)) : 0,
      ingredients: splitLines(ingredients),
      steps: splitLines(steps),
    });
    if (!edit.success) {
      const field = edit.error.issues[0]?.path[0];
      setError(
        field === "servings"
          ? "Bitte eine Portionenzahl zwischen 1 und 24 angeben."
          : field === "minutes"
            ? "Bitte die Zeit in ganzen Minuten angeben."
            : (edit.error.issues[0]?.message ?? "Bitte die Angaben prüfen."),
      );
      return;
    }
    setBusy("speichern");
    setError(null);
    const result = await patchRecipe(recipe.id, { action: "bearbeiten", recipe: edit.data });
    if (!result.ok) {
      setError(result.message);
      setBusy(null);
      return;
    }
    done();
  };

  const readCaption = async () => {
    setBusy("auslesen");
    setError(null);
    const result = await patchRecipe(recipe.id, { action: "auslesen", caption });
    if (!result.ok) {
      setError(result.message);
      setBusy(null);
      return;
    }
    done();
  };

  const field = "w-full rounded-[14px] bg-line/50 px-4 py-3 text-[16px] text-ink placeholder:text-ink-3 focus:outline-none focus:ring-2 focus:ring-ink-3";
  const label = "mb-1.5 block text-[13px] font-semibold text-ink-2";

  return (
    <Sheet open={open} onClose={onClose} title="Rezept ergänzen">
      <form onSubmit={save} aria-busy={busy !== null} className="flex flex-col gap-4">
        {social && aiAvailable && (
          <section className="rounded-[18px] bg-line/30 p-4">
            <label htmlFor="edit-caption" className={label}>
              Beschreibung aus dem Video
            </label>
            <textarea
              id="edit-caption"
              rows={4}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Text unter dem Video hier einfügen …"
              className={field}
            />
            <button
              type="button"
              onClick={readCaption}
              disabled={busy !== null || caption.trim().length < 10}
              className="mt-2.5 inline-flex min-h-11 items-center gap-2 rounded-full bg-raised px-4 text-[15px] font-semibold transition hover:brightness-110 disabled:opacity-50"
            >
              {busy === "auslesen" ? (
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles size={16} strokeWidth={1.8} aria-hidden="true" />
              )}
              Mit KI auslesen
            </button>
            <p className="mt-2 text-[12px] text-ink-3">Ersetzt Zutaten und Zubereitung. Fehlende Mengen werden als Vorschlag markiert.</p>
          </section>
        )}

        <div>
          <label htmlFor="edit-title" className={label}>
            Titel
          </label>
          <input id="edit-title" value={title} onChange={(e) => setTitle(e.target.value)} className={field} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="edit-servings" className={label}>
              Portionen
            </label>
            <input id="edit-servings" inputMode="decimal" value={servings} onChange={(e) => setServings(e.target.value)} className={field} />
          </div>
          <div>
            <label htmlFor="edit-minutes" className={label}>
              Minuten
            </label>
            <input id="edit-minutes" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="–" className={field} />
          </div>
        </div>
        <div>
          <label htmlFor="edit-ingredients" className={label}>
            Zutaten – eine pro Zeile, z. B. „200 g Spaghetti“
          </label>
          <textarea id="edit-ingredients" rows={7} value={ingredients} onChange={(e) => setIngredients(e.target.value)} className={field} />
        </div>
        <div>
          <label htmlFor="edit-steps" className={label}>
            Zubereitung – ein Schritt pro Zeile
          </label>
          <textarea id="edit-steps" rows={5} value={steps} onChange={(e) => setSteps(e.target.value)} className={field} />
        </div>

        <p aria-live="polite" className="min-h-5 text-[13px] text-accent">
          {error}
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="h-12 flex-1 rounded-full bg-line text-[16px] font-semibold transition hover:bg-raised"
          >
            Abbrechen
          </button>
          <button
            type="submit"
            disabled={busy !== null}
            className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-ink text-[16px] font-semibold text-canvas transition hover:bg-white disabled:opacity-70"
          >
            {busy === "speichern" && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            Speichern
          </button>
        </div>
        <p className="text-[12px] text-ink-3">Gespeicherte Mengen gelten als bestätigt.</p>
      </form>
    </Sheet>
  );
}
