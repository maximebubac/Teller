"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, Link2, Loader2, Soup } from "lucide-react";
import { formatEuro, formatViews } from "@/lib/core/format";
import { STORE_LABEL } from "@/lib/core/stores";
import type { Recipe, RecipeSourceKind } from "@/lib/core/types";
import { isApproximate, type RecipePricing } from "@/lib/planner/evaluate";
import { detectRecipeSource } from "@/lib/recipes/detect-source";
import { VideoThumb } from "../recipe-visual";
import { RemoteImage } from "../remote-image";
import { useTeller } from "../teller-provider";
import { ChipGroup } from "../ui/chip-group";
import { PageHeader } from "../ui/page-header";

type SourceFilter = "alle" | RecipeSourceKind;
type SortKey = "preis" | "angebote" | "beliebtheit";

const SOURCE_LABEL: Record<RecipeSourceKind, string> = { tiktok: "TikTok", instagram: "Instagram", web: "Web" };
const SORT_LABEL: Record<SortKey, string> = { preis: "Preis", angebote: "Angeboten", beliebtheit: "Beliebtheit" };
const SORT_NEXT: Record<SortKey, SortKey> = { preis: "angebote", angebote: "beliebtheit", beliebtheit: "preis" };

export function DiscoverScreen() {
  const { state, priceOf, recipes } = useTeller();
  const { mode } = state.settings;
  const [source, setSource] = useState<SourceFilter>("alle");
  const [sort, setSort] = useState<SortKey>("preis");

  const feed = recipes.filter((r) => r.viral && (source === "alle" || r.source.kind === source))
    .map((recipe) => ({ recipe, pricing: priceOf(recipe) }))
    .sort((a, b) => {
      if (sort === "angebote") return b.pricing.offerCount - a.pricing.offerCount || a.pricing.perPortionCents - b.pricing.perPortionCents;
      if (sort === "beliebtheit") return (b.recipe.source.views ?? 0) - (a.recipe.source.views ?? 0);
      return a.pricing.missingCount - b.pricing.missingCount || a.pricing.perPortionCents - b.pricing.perPortionCents;
    });

  return (
    <main className="px-5 pb-tabbar">
      <PageHeader label={`Preise für: ${mode === "alle" ? "Günstigste Kombi" : `Nur ${STORE_LABEL[mode]}`}`} title="Entdecken" />
      <ImportField />
      <MyRecipes />

      <ChipGroup
        className="mt-8"
        label="Quelle"
        layoutId="discover-source"
        value={source}
        onChange={setSource}
        options={[
          { value: "alle", label: "Alle" },
          { value: "tiktok", label: "TikTok" },
          { value: "instagram", label: "Instagram" },
          { value: "web", label: "Web" },
        ]}
      />

      <div className="mt-8 mb-3.5 flex items-center justify-between">
        <h2 className="text-section">Gerade viral</h2>
        <button
          type="button"
          onClick={() => setSort(SORT_NEXT[sort])}
          className="min-h-11 text-[15px] text-ink-2 transition-colors hover:text-ink"
          aria-label={`Sortiert nach ${SORT_LABEL[sort]}. Tippen zum Ändern.`}
        >
          sortiert nach {SORT_LABEL[sort]}
        </button>
      </div>

      <ul className="grid grid-cols-2 gap-3">
        <AnimatePresence initial={false} mode="popLayout">
          {feed.map(({ recipe, pricing }) => (
            <motion.li
              key={recipe.id}
              layout
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            >
              <ViralCard recipe={recipe} pricing={pricing} />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <p className="mt-4 px-1 text-[13px] text-ink-3">
        Beispieldaten. Der echte Feed kommt in Etappe 5–6 über oEmbed und eine tägliche Websuche.
      </p>
    </main>
  );
}

function ImportField() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "info" | "error" } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = detectRecipeSource(value);
    if (!result.ok) {
      setMessage({ tone: "error", text: result.reason === "leer" ? "Bitte zuerst einen Link einfügen." : "Das sieht nicht nach einem Link aus." });
      return;
    }
    if (result.kind !== "web") {
      // TODO(Etappe 5): TikTok/Instagram per oEmbed + KI-Extraktion.
      setMessage({ tone: "info", text: `${SOURCE_LABEL[result.kind]}-Link erkannt. Der Import folgt in Etappe 5.` });
      return;
    }
    setBusy(true);
    setMessage({ tone: "info", text: `Lese Rezept von ${result.url.hostname} …` });
    try {
      const res = await fetch("/api/recipes/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: result.url.toString() }),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok: true; id: string; existing: boolean; warnings: string[] }
        | { ok: false; message: string }
        | null;
      if (!data || !data.ok) {
        setMessage({ tone: "error", text: data?.message ?? "Der Import ist fehlgeschlagen." });
        return;
      }
      setValue("");
      setMessage(null);
      router.push(`/rezepte/${data.id}${data.existing ? "" : "?neu=1"}`);
      router.refresh();
    } catch {
      setMessage({ tone: "error", text: "Keine Verbindung zum Server." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} aria-busy={busy}>
      <div className="flex items-center gap-2 rounded-[18px] bg-card py-1.5 pr-1.5 pl-4">
        <Link2 size={18} strokeWidth={1.8} className="shrink-0 text-ink-3" aria-hidden="true" />
        <label htmlFor="import-url" className="sr-only">
          Rezept-Link
        </label>
        <input
          id="import-url"
          type="url"
          inputMode="url"
          autoComplete="off"
          value={value}
          disabled={busy}
          onChange={(e) => setValue(e.target.value)}
          placeholder="TikTok-, Instagram- oder Rezept-Link einfügen"
          className="min-w-0 flex-1 bg-transparent py-2.5 text-[16px] text-ink placeholder:text-ink-3 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[14px] bg-accent px-4 text-[16px] font-semibold text-canvas transition hover:brightness-110 disabled:opacity-70"
        >
          {busy && <Loader2 size={16} strokeWidth={2} className="animate-spin" aria-hidden="true" />}
          Import
        </button>
      </div>
      <p aria-live="polite" className={`mt-2 min-h-5 px-1 text-[13px] ${message?.tone === "error" ? "text-accent" : "text-ink-2"}`}>
        {message?.text}
      </p>
    </form>
  );
}

const MY_RECIPES_PREVIEW = 4;

/** Rezeptbibliothek: importierte zuerst, dann mitgelieferte. */
function MyRecipes() {
  const { recipes, priceOf } = useTeller();
  const [expanded, setExpanded] = useState(false);
  const library = recipes.filter((r) => !r.viral);
  const visible = expanded ? library : library.slice(0, MY_RECIPES_PREVIEW);

  return (
    <section className="mt-3">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-section">Meine Rezepte</h2>
        {library.length > MY_RECIPES_PREVIEW && (
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="min-h-11 text-[15px] text-ink-2 transition-colors hover:text-ink"
            aria-expanded={expanded}
          >
            {expanded ? "Weniger" : `Alle ${library.length}`}
          </button>
        )}
      </div>
      <ul className="divide-y divide-line overflow-hidden rounded-card bg-card">
        {visible.map((recipe) => {
          const pricing = priceOf(recipe);
          const meta = [recipe.source.name, recipe.minutes ? `${recipe.minutes} Min` : null, dietLabel(recipe)].filter(Boolean).join(" · ");
          return (
            <li key={recipe.id}>
              <Link href={`/rezepte/${recipe.id}`} className="flex min-h-[72px] items-center gap-3.5 px-4 py-2.5 transition-colors hover:bg-line/50">
                <RemoteImage
                  src={recipe.imageUrl}
                  alt=""
                  className="size-12 shrink-0 rounded-[12px] object-cover"
                  fallback={
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-[12px] bg-line text-ink-3">
                      <Soup size={20} strokeWidth={1.8} aria-hidden="true" />
                    </span>
                  }
                />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[16px] leading-snug font-medium">{recipe.title}</span>
                  <span className="mt-0.5 flex gap-1.5 text-[13px] text-ink-2">
                    <span className="min-w-0 truncate">{meta}</span>
                    <span aria-hidden="true">·</span>
                    {recipe.status === "unvollstaendig" ? (
                      <span className="shrink-0 text-ink-3">unvollständig</span>
                    ) : (
                      <span className="shrink-0 text-ink tabular-nums">
                        {isApproximate(pricing) ? "≈ " : ""}
                        {formatEuro(pricing.perPortionCents)} / Port.
                      </span>
                    )}
                  </span>
                </span>
                <ChevronRight size={16} strokeWidth={1.8} className="shrink-0 text-ink-3" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function dietLabel(recipe: Recipe): string | null {
  if (recipe.diet.includes("vegan")) return "vegan";
  if (recipe.diet.includes("vegetarisch")) return "vegetarisch";
  return null;
}

function ViralCard({ recipe, pricing }: { recipe: Recipe; pricing: RecipePricing }) {
  const meta = [`${recipe.minutes} Min`, dietLabel(recipe)].filter(Boolean).join(" · ");
  return (
    <Link href={`/rezepte/${recipe.id}`} className="block overflow-hidden rounded-card bg-card transition-transform duration-200 active:scale-[0.98]">
      <div className="relative">
        <VideoThumb tint={recipe.tint} className="h-[104px]" />
        <span className="absolute top-2.5 left-2.5 rounded-md bg-canvas/75 px-2 py-1 text-[12px] font-semibold">
          {SOURCE_LABEL[recipe.source.kind]}
        </span>
        <span className="absolute right-2.5 bottom-2.5 rounded-md bg-canvas/75 px-2 py-1 text-[12px] font-semibold">
          {recipe.source.views ? formatViews(recipe.source.views) : recipe.source.badge}
        </span>
      </div>
      <div className="p-3.5">
        <h3 className="line-clamp-2 min-h-[2.5em] text-[16px] leading-tight font-semibold">{recipe.title}</h3>
        <p className="mt-1.5 text-[14px] text-ink-2">{meta}</p>
        <p className="mt-1 text-[14px] leading-snug font-semibold">
          {isApproximate(pricing) ? "≈ " : ""}
          {formatEuro(pricing.perPortionCents)} / Port.
          {pricing.offerCount > 0 && <span className="text-save"> · {pricing.offerCount} im Angebot</span>}
          {pricing.missingCount > 0 && (
            <span className="block font-normal text-ink-3">
              {pricing.missingCount} {pricing.missingCount === 1 ? "Zutat" : "Zutaten"} nicht erhältlich
            </span>
          )}
        </p>
      </div>
    </Link>
  );
}
