"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeftRight, ChevronLeft, ExternalLink, Trash2 } from "lucide-react";
import { DAY_LONG, DAY_SHORT } from "@/lib/core/dates";
import { formatAmount, formatEuro } from "@/lib/core/format";
import type { Ingredient, Recipe } from "@/lib/core/types";
import { comparableCost, isApproximate, type IngredientPrice } from "@/lib/planner/evaluate";
import { unitLabel } from "@/lib/recipes/units";
import { pickSwap, swapCandidates } from "@/lib/planner/swap";
import { BowlIllustration, VideoThumb } from "../recipe-visual";
import { RemoteImage } from "../remote-image";
import { useTeller } from "../teller-provider";
import { AnimatedEuro } from "../ui/animated-euro";
import { StoreBadge } from "../ui/badges";
import { IconButton } from "../ui/icon-button";
import { Segmented } from "../ui/segmented";
import { Sheet } from "../ui/sheet";

type Tab = "zutaten" | "zubereitung";

/** „2–3 Zehen“, „≈ 1 Stück“; skaliert auf die eingestellte Personenzahl. */
function amountText(ing: Ingredient, factor: number): string {
  if (ing.amount === null) return "";
  const max = ing.amountMax != null ? ing.amountMax * factor : null;
  const amount = ing.amount * factor;
  const number = max !== null && max > amount ? `${formatAmount(amount)}–${formatAmount(max)}` : formatAmount(amount);
  return [ing.qtyEstimated ? "≈" : "", number, unitLabel(ing.unit, max ?? amount)].filter(Boolean).join(" ");
}

export function RecipeDetail({
  initialRecipe,
  isNew,
  dayParam,
}: {
  /** Vom Server geladen – die Bibliothek im Kontext kann kurz nach einem Import noch veraltet sein */
  initialRecipe: Recipe;
  isNew: boolean;
  dayParam: number | null;
}) {
  const router = useRouter();
  const { state, dispatch, days, priceOf, recipes, recipeById, preferences } = useTeller();
  const [tab, setTab] = useState<Tab>("zutaten");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const recipe = recipeById.get(initialRecipe.id) ?? initialRecipe;
  const { persons, meals } = state.settings;
  const activePlan = state.plan.slice(0, meals);
  const dayIndex =
    dayParam !== null && activePlan[dayParam] === recipe.id ? dayParam : activePlan.indexOf(recipe.id);
  const inPlan = dayIndex >= 0;
  const pricing = priceOf(recipe);
  const factor = persons / recipe.servings;
  const social = recipe.source.kind !== "web";
  const incomplete = recipe.status === "unvollstaendig";
  const approx = isApproximate(pricing);

  const back = () => (window.history.length > 1 ? router.back() : router.push("/plan"));

  const swap = () => {
    // TODO(Etappe 4): Kandidaten über die Bewertungsfunktion des Planers ranken.
    const plan = state.plan.map((id) => recipeById.get(id) ?? recipe);
    const next = pickSwap(
      swapCandidates(recipes, plan, dayIndex, preferences),
      (r) => comparableCost(priceOf(r)),
      state.swapCursor[dayIndex],
    );
    if (!next) return;
    dispatch({ type: "setDay", dayIndex, recipeId: next.id, advanceCursor: true });
    router.replace(`/rezepte/${next.id}?tag=${dayIndex}`);
  };

  const addToDay = (day: number) => {
    dispatch({ type: "setDay", dayIndex: day, recipeId: recipe.id });
    setPickerOpen(false);
    router.push("/plan");
  };

  const remove = async () => {
    if (!window.confirm(`„${recipe.title}“ aus deinen Rezepten löschen?`)) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/recipes/${encodeURIComponent(recipe.id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error(String(res.status));
      router.push("/entdecken");
      router.refresh();
    } catch {
      setDeleteError("Löschen hat nicht geklappt. Bitte später erneut versuchen.");
      setDeleting(false);
    }
  };

  const label = inPlan
    ? `${DAY_LONG[dayIndex]} · Abendessen`
    : recipe.viral
      ? `Gerade viral · ${recipe.source.name}`
      : isNew
        ? "Neu importiert"
        : "Rezept";

  return (
    <main className="pb-[calc(env(safe-area-inset-bottom)+112px)]">
      <div className="relative h-[232px] overflow-hidden bg-card">
        {social ? (
          <VideoThumb tint={recipe.tint} className="h-full" />
        ) : (
          <RemoteImage
            src={recipe.imageUrl}
            alt=""
            className="h-full w-full object-cover"
            fallback={
              <div className="flex h-full items-center justify-center pt-6">
                <BowlIllustration className="w-36 text-raised" />
              </div>
            }
          />
        )}
        {recipe.imageUrl && !social && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-canvas/70 to-transparent" />
        )}
        <div className="absolute inset-x-5 top-[calc(env(safe-area-inset-top)+44px)] flex justify-between">
          <IconButton icon={ChevronLeft} label="Zurück" onClick={back} className="bg-canvas/70 backdrop-blur" />
          {inPlan && (
            <IconButton icon={ArrowLeftRight} label="Rezept tauschen" onClick={swap} className="bg-canvas/70 backdrop-blur" />
          )}
        </div>
      </div>

      <div className="px-5">
        <p className="label-caps mt-6 font-semibold text-accent">{label}</p>
        <h1 className="mt-1.5 text-[28px] leading-tight font-bold tracking-[-0.025em]">{recipe.title}</h1>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[16px] text-ink-2">
          {recipe.minutes > 0 && <span>{recipe.minutes} Min</span>}
          <span>
            {persons} {persons === 1 ? "Portion" : "Portionen"}
          </span>
          {recipe.ingredients.length > 0 && (
            <span className="font-semibold text-ink">
              <AnimatedEuro cents={pricing.perPortionCents} approx={approx} /> / Portion
            </span>
          )}
        </p>
        {incomplete && (
          <p className="mt-3 rounded-[14px] bg-card px-4 py-3 text-[14px] text-ink-2">
            <span className="font-semibold text-ink">Unvollständig.</span> Die Quelle liefert nicht alle Angaben
            {recipe.ingredients.length === 0 ? " (keine Zutaten)" : recipe.steps.length === 0 ? " (keine Zubereitung)" : ""}.
            Bis dahin wird das Rezept nicht automatisch eingeplant.
          </p>
        )}
        <p className="mt-2 text-[14px] text-ink-3">
          {social ? `Von ${recipe.source.creator} auf ${recipe.source.name}` : `Importiert von ${recipe.source.name}`} ·{" "}
          <a
            href={recipe.source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-ink-2 underline-offset-2 hover:underline"
          >
            Original öffnen
            <ExternalLink size={12} strokeWidth={1.8} aria-hidden="true" />
          </a>
        </p>

        <div className="mt-5">
          <Segmented
            label="Rezeptansicht"
            layoutId="recipe-tab"
            value={tab}
            onChange={setTab}
            options={[
              { value: "zutaten", label: "Zutaten" },
              { value: "zubereitung", label: "Zubereitung" },
            ]}
          />
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={tab}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            role="tabpanel"
            aria-label={tab === "zutaten" ? "Zutaten" : "Zubereitung"}
          >
            {tab === "zutaten" && recipe.ingredients.length === 0 ? (
              <EmptyPanel text="Keine Zutaten gefunden. Im Original nachsehen." />
            ) : tab === "zubereitung" && recipe.steps.length === 0 ? (
              <EmptyPanel text="Keine Zubereitung gefunden. Im Original nachsehen." />
            ) : tab === "zutaten" ? (
              <ul className="mt-3 divide-y divide-line border-b border-line">
                {recipe.ingredients.map((ing, i) => (
                  <IngredientRow key={i} ingredient={ing} price={pricing.ingredients[i]} amount={amountText(ing, factor)} />
                ))}
              </ul>
            ) : (
              <ol className="mt-5 flex flex-col gap-5">
                {recipe.steps.map((step, i) => (
                  <li key={i} className="flex gap-4">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-card text-[14px] font-semibold text-ink-2">
                      {i + 1}
                    </span>
                    <p className="pt-0.5 text-[16px] leading-relaxed">{step}</p>
                  </li>
                ))}
              </ol>
            )}
          </motion.div>
        </AnimatePresence>

        {recipe.imported && !inPlan && (
          <div className="mt-8">
            <button
              type="button"
              onClick={remove}
              disabled={deleting}
              className="inline-flex min-h-11 items-center gap-2 text-[15px] text-ink-2 transition-colors hover:text-accent disabled:opacity-60"
            >
              <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />
              {deleting ? "Wird gelöscht …" : "Rezept löschen"}
            </button>
            {deleteError && (
              <p role="alert" className="mt-1 text-[13px] text-accent">
                {deleteError}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/90 backdrop-blur-xl">
        <div className="mx-auto max-w-[480px] px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+16px)]">
          {inPlan ? (
            <Link
              href="/liste"
              className="flex h-14 w-full items-center justify-center rounded-full bg-ink text-[17px] font-semibold text-canvas transition hover:bg-white"
            >
              Zur Einkaufsliste ·&nbsp;
              <AnimatedEuro cents={pricing.totalCents} approx={approx} />
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="flex h-14 w-full items-center justify-center rounded-full bg-ink text-[17px] font-semibold text-canvas transition hover:bg-white"
            >
              In den Plan übernehmen
              {recipe.ingredients.length > 0 && ` · ${approx ? "≈ " : ""}${formatEuro(pricing.totalCents)}`}
            </button>
          )}
        </div>
      </div>

      <Sheet open={pickerOpen} onClose={() => setPickerOpen(false)} title="Welchen Tag ersetzen?">
        <ul className="divide-y divide-line overflow-hidden rounded-[18px] bg-line/40">
          {days.map(({ dayIndex: d, recipe: current }) => (
            <li key={d}>
              <button
                type="button"
                onClick={() => addToDay(d)}
                className="flex min-h-[52px] w-full items-center gap-4 px-4 text-left transition-colors hover:bg-line"
              >
                <span className="w-7 text-[15px] font-semibold text-ink-2">{DAY_SHORT[d]}</span>
                <span className="truncate text-[16px]">{current.title}</span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </main>
  );
}

function EmptyPanel({ text }: { text: string }) {
  return <p className="mt-5 rounded-[14px] bg-card px-4 py-4 text-[15px] text-ink-2">{text}</p>;
}

function priceText(price: IngredientPrice): string {
  if (price.pantry) return "Vorrat";
  if (price.unmatched) return "ohne Preis";
  if (price.unavailable) return "fehlt";
  return `${price.estimated ? "≈ " : ""}${formatEuro(price.cents ?? 0)}`;
}

function IngredientRow({ ingredient, price, amount }: { ingredient: Ingredient; price: IngredientPrice; amount: string }) {
  return (
    <li className="flex min-h-[56px] items-center gap-3 py-2">
      <span className="w-[76px] shrink-0 text-[15px] text-ink-2">{amount}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[17px]">{ingredient.name}</span>
        {ingredient.note && <span className="block text-[13px] text-ink-3">{ingredient.note}</span>}
      </span>
      {price.isOffer && price.store && <StoreBadge store={price.store} />}
      <span
        className={`w-[76px] shrink-0 text-right text-[15px] tabular-nums ${price.unmatched ? "text-ink-3" : "text-ink-2"}`}
      >
        {priceText(price)}
      </span>
    </li>
  );
}
