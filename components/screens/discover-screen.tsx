"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link2 } from "lucide-react";
import { formatEuro, formatViews } from "@/lib/core/format";
import { STORE_LABEL } from "@/lib/core/stores";
import type { Recipe, RecipeSourceKind } from "@/lib/core/types";
import { RECIPES } from "@/lib/mock/recipes";
import type { RecipePricing } from "@/lib/planner/evaluate";
import { detectRecipeSource } from "@/lib/recipes/detect-source";
import { VideoThumb } from "../recipe-visual";
import { useTeller } from "../teller-provider";
import { ChipGroup } from "../ui/chip-group";
import { PageHeader } from "../ui/page-header";

type SourceFilter = "alle" | RecipeSourceKind;
type SortKey = "preis" | "angebote" | "beliebtheit";

const SOURCE_LABEL: Record<RecipeSourceKind, string> = { tiktok: "TikTok", instagram: "Instagram", web: "Web" };
const SORT_LABEL: Record<SortKey, string> = { preis: "Preis", angebote: "Angeboten", beliebtheit: "Beliebtheit" };
const SORT_NEXT: Record<SortKey, SortKey> = { preis: "angebote", angebote: "beliebtheit", beliebtheit: "preis" };

export function DiscoverScreen() {
  const { state, priceOf } = useTeller();
  const { mode } = state.settings;
  const [source, setSource] = useState<SourceFilter>("alle");
  const [sort, setSort] = useState<SortKey>("preis");

  const feed = RECIPES.filter((r) => r.viral && (source === "alle" || r.source.kind === source))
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

      <ChipGroup
        className="mt-5"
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

      <div className="mt-7 mb-3.5 flex items-center justify-between">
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
  const [value, setValue] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = detectRecipeSource(value);
    if (!result.ok) {
      setMessage(result.reason === "leer" ? "Bitte zuerst einen Link einfügen." : "Das sieht nicht nach einem Link aus.");
      return;
    }
    // TODO(Etappe 2/5): Web-Import per JSON-LD (Etappe 2), TikTok/Instagram per oEmbed + KI-Extraktion (Etappe 5).
    setMessage(
      result.kind === "web"
        ? `Rezeptseite erkannt (${result.url.hostname}). Der Import folgt in Etappe 2.`
        : `${SOURCE_LABEL[result.kind]}-Link erkannt. Der Import folgt in Etappe 5.`,
    );
  };

  return (
    <form onSubmit={submit}>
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
          onChange={(e) => setValue(e.target.value)}
          placeholder="TikTok-, Instagram- oder Rezept-Link einfügen"
          className="min-w-0 flex-1 bg-transparent py-2.5 text-[16px] text-ink placeholder:text-ink-3 focus:outline-none"
        />
        <button
          type="submit"
          className="min-h-11 shrink-0 rounded-[14px] bg-accent px-4 text-[16px] font-semibold text-canvas transition hover:brightness-110"
        >
          Import
        </button>
      </div>
      <p aria-live="polite" className="mt-2 min-h-5 px-1 text-[13px] text-ink-2">
        {message}
      </p>
    </form>
  );
}

function ViralCard({ recipe, pricing }: { recipe: Recipe; pricing: RecipePricing }) {
  const meta = [`${recipe.minutes} Min`, recipe.diet.includes("vegan") ? "vegan" : recipe.diet.includes("vegetarisch") ? "vegetarisch" : null]
    .filter(Boolean)
    .join(" · ");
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
          {pricing.missingCount > 0 || pricing.estimated ? "≈ " : ""}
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
