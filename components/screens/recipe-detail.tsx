"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeftRight, Check, ChevronLeft, ExternalLink, Pencil, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import { DAY_LONG } from "@/lib/core/dates";
import { formatAmount, formatEuro } from "@/lib/core/format";
import type { Ingredient, Recipe } from "@/lib/core/types";
import { isApproximate, type IngredientPrice } from "@/lib/planner/evaluate";
import { unitLabel } from "@/lib/recipes/units";
import { enforcePreferences, rankSwapCandidates } from "@/lib/planner/optimizer";
import { cookingPortions, type Rating } from "@/lib/app/state";
import { DayPickerSheet } from "../day-picker-sheet";
import { RecipeEditor } from "../recipe-editor";
import { RecipeArt } from "../recipe-art";
import { VideoThumb } from "../recipe-visual";
import { RemoteImage } from "../remote-image";
import { useTeller } from "../teller-provider";
import { AnimatedEuro } from "../ui/animated-euro";
import { StoreBadge } from "../ui/badges";
import { IconButton } from "../ui/icon-button";
import { Segmented } from "../ui/segmented";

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
  const { state, dispatch, days, priceOf, recipes, recipeById, preferences, planContext, aiAvailable, feed, fullPlan } = useTeller();
  const [tab, setTab] = useState<Tab>("zutaten");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const recipe = recipeById.get(initialRecipe.id) ?? initialRecipe;
  const { meals, lunchPortions } = state.settings;
  const persons = cookingPortions(state.settings);
  const activePlan = state.plan.slice(0, meals);
  const dayIndex =
    dayParam !== null && activePlan[dayParam] === recipe.id ? dayParam : activePlan.indexOf(recipe.id);
  const inPlan = dayIndex >= 0;
  const pricing = priceOf(recipe);
  const factor = persons / recipe.servings;
  const social = recipe.source.kind === "tiktok" || recipe.source.kind === "instagram";
  const fromAi = recipe.source.kind === "ki";
  const incomplete = recipe.status === "unvollstaendig";
  const approx = isApproximate(pricing);
  const suggestedCount = recipe.ingredients.filter((i) => i.qtySuggested).length;
  // Nur noch Mengenvorschläge offen: dann reicht der Vorschlags-Hinweis
  const onlySuggestionsMissing = suggestedCount > 0 && recipe.ingredients.length > 0 && recipe.steps.length > 0;

  const openEditor = () => {
    setEditorKey((k) => k + 1);
    setEditorOpen(true);
  };

  /** „Mengen passen“: KI-Vorschläge übernehmen */
  const confirmSuggestions = async () => {
    setConfirming(true);
    setConfirmError(null);
    try {
      const res = await fetch(`/api/recipes/${encodeURIComponent(recipe.id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "bestaetigen" }),
      });
      if (!res.ok) throw new Error(String(res.status));
      router.refresh();
    } catch {
      setConfirmError("Das hat nicht geklappt. Bitte erneut versuchen.");
    } finally {
      setConfirming(false);
    }
  };

  const back = () => (window.history.length > 1 ? router.back() : router.push("/plan"));

  const rating = state.ratings[recipe.id] ?? null;
  const rate = (next: Rating) => {
    const value = rating === next ? null : next;
    dispatch({ type: "rateRecipe", recipeId: recipe.id, rating: value });
    if (value !== -1 || !fullPlan.some((r) => r.id === recipe.id)) return;
    // „Nicht nochmal“ für ein eingeplantes Rezept: sofort durch das beste passende ersetzen
    const disliked = new Set(preferences.disliked ?? []).add(recipe.id);
    const adjusted = enforcePreferences(fullPlan, recipes, planContext, { ...preferences, disliked });
    dispatch({ type: "setPlan", plan: adjusted.map((r) => r.id) });
  };

  const swap = () => {
    // Kandidaten nach Bewertung des ganzen Plans (Budget, Angebote, geteilte Zutaten, Abwechslung)
    const plan = days.map((d) => d.recipe);
    const ranked = rankSwapCandidates(plan, dayIndex, recipes, planContext, preferences);
    if (ranked.length === 0) return;
    const next = ranked[state.swapCursor[dayIndex] % ranked.length];
    dispatch({ type: "setDay", dayIndex, recipeId: next.id, advanceCursor: true });
    router.replace(`/rezepte/${next.id}?tag=${dayIndex}`);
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
      : fromAi
        ? `${isNew ? "Neu · " : ""}KI-Vorschlag`
        : isNew
          ? "Neu importiert"
          : recipe.source.kind === "teller"
            ? "Teller-Rezept"
            : "Rezept";

  return (
    <main className="pb-[calc(env(safe-area-inset-bottom)+112px)]">
      <div className="relative h-[232px] overflow-hidden bg-card">
        {social ? (
          <VideoThumb recipe={recipe} className="h-full" />
        ) : (
          <RemoteImage
            src={recipe.imageUrl}
            alt=""
            className="h-full w-full object-cover"
            fallback={<RecipeArt recipe={recipe} className="h-full w-full" />}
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
            {lunchPortions > 0 && ` (${lunchPortions} fürs Mittagessen)`}
          </span>
          {recipe.ingredients.length > 0 && (
            <span className="font-semibold text-ink">
              <AnimatedEuro cents={pricing.perPortionCents} approx={approx} /> / Portion
            </span>
          )}
        </p>
        {incomplete && !onlySuggestionsMissing && (
          <div className="mt-3 rounded-[14px] bg-card px-4 py-3 text-[14px] text-ink-2">
            <p>
              <span className="font-semibold text-ink">Unvollständig.</span>{" "}
              {recipe.ingredients.length === 0
                ? "Es fehlen die Zutaten."
                : recipe.steps.length === 0
                  ? "Es fehlt die Zubereitung."
                  : "Die Quelle liefert nicht alle Angaben."}{" "}
              Bis dahin wird das Rezept nicht automatisch eingeplant.
            </p>
            {recipe.imported && (
              <button
                type="button"
                onClick={openEditor}
                className="mt-2 inline-flex min-h-11 items-center gap-2 font-semibold text-ink underline-offset-2 hover:underline"
              >
                <Pencil size={15} strokeWidth={1.8} aria-hidden="true" />
                Jetzt ergänzen
              </button>
            )}
          </div>
        )}
        {suggestedCount > 0 && (
          <div className="mt-3 rounded-[14px] border border-line px-4 py-3 text-[14px] text-ink-2">
            <p>
              <span className="font-semibold text-ink">
                {suggestedCount === 1 ? "1 Menge ist ein Vorschlag" : `${suggestedCount} Mengen sind Vorschläge`}.
              </span>{" "}
              Sie standen nicht in der Beschreibung und wurden von der KI geschätzt (markiert mit „Vorschlag“). Bis du sie
              bestätigst, wird das Rezept nicht automatisch eingeplant.
            </p>
            <div className="mt-2 flex gap-4">
              <button
                type="button"
                onClick={confirmSuggestions}
                disabled={confirming}
                className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink disabled:opacity-60"
              >
                <Check size={16} strokeWidth={2} aria-hidden="true" />
                Mengen passen
              </button>
              <button type="button" onClick={openEditor} className="inline-flex min-h-11 items-center gap-1.5 text-ink-2 hover:text-ink">
                <Pencil size={15} strokeWidth={1.8} aria-hidden="true" />
                Anpassen
              </button>
            </div>
            {confirmError && (
              <p role="alert" className="text-[13px] text-accent">
                {confirmError}
              </p>
            )}
          </div>
        )}
        {fromAi ? (
          <div className="mt-3 rounded-[14px] border border-line px-4 py-3 text-[14px] text-ink-2">
            {recipe.caption && <p className="text-ink">{recipe.caption}</p>}
            <p className={recipe.caption ? "mt-1" : ""}>
              Von der KI erdacht, nicht aus einer Quelle übernommen – Mengen, Zeiten und Garstufen bitte mit gesundem
              Menschenverstand prüfen. Über „Bearbeiten“ kannst du alles anpassen.
            </p>
          </div>
        ) : recipe.source.kind === "teller" || !recipe.source.url ? (
          <p className="mt-2 text-[14px] text-ink-3">Aus der Teller-Sammlung · eigenes Rezept, keine fremde Quelle</p>
        ) : (
        <p className="mt-2 text-[14px] text-ink-3">
          {social
            ? `${recipe.source.creator ? `Von ${recipe.source.creator} auf ` : "Von "}${recipe.source.name}`
            : `Importiert von ${recipe.source.name}`}{" "}
          ·{" "}
          <a
            href={recipe.source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-ink-2 underline-offset-2 hover:underline"
          >
            {social ? "Im Video ansehen" : "Original öffnen"}
            <ExternalLink size={12} strokeWidth={1.8} aria-hidden="true" />
          </a>
        </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Bewertung">
          <button
            type="button"
            onClick={() => rate(1)}
            aria-pressed={rating === 1}
            className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[15px] font-semibold transition-colors ${
              rating === 1 ? "bg-save text-canvas" : "bg-card text-ink hover:bg-line"
            }`}
          >
            <ThumbsUp size={16} strokeWidth={1.8} aria-hidden="true" /> Schmeckt uns
          </button>
          <button
            type="button"
            onClick={() => rate(-1)}
            aria-pressed={rating === -1}
            className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[15px] font-semibold transition-colors ${
              rating === -1 ? "bg-accent text-canvas" : "bg-card text-ink hover:bg-line"
            }`}
          >
            <ThumbsDown size={16} strokeWidth={1.8} aria-hidden="true" /> Nicht nochmal
          </button>
        </div>
        {rating !== null && (
          <p className="mt-1.5 text-[13px] text-ink-3">
            {rating === 1
              ? "Kommt öfter in den Wochenplan."
              : "Wird nicht mehr eingeplant. Nochmal tippen hebt das auf."}
          </p>
        )}

        {feed.reasons[recipe.id] && (
          <p className="mt-1 text-[13px] text-ink-3">Laut Websuche: {feed.reasons[recipe.id]}</p>
        )}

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
              <EmptyPanel
                text={`Keine Zutaten gefunden. ${recipe.imported ? "Über „Jetzt ergänzen“ eintragen oder im Original nachsehen." : "Im Original nachsehen."}`}
              />
            ) : tab === "zubereitung" && recipe.steps.length === 0 ? (
              <EmptyPanel
                text={`Keine Zubereitung gefunden. ${recipe.imported ? "Über „Bearbeiten“ eintragen oder im Original nachsehen." : "Im Original nachsehen."}`}
              />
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

        {recipe.imported && (
          <div className="mt-8 flex flex-wrap gap-x-6">
            <button
              type="button"
              onClick={openEditor}
              className="inline-flex min-h-11 items-center gap-2 text-[15px] text-ink-2 transition-colors hover:text-ink"
            >
              <Pencil size={16} strokeWidth={1.8} aria-hidden="true" />
              Bearbeiten
            </button>
            {!inPlan && (
              <button
                type="button"
                onClick={remove}
                disabled={deleting}
                className="inline-flex min-h-11 items-center gap-2 text-[15px] text-ink-2 transition-colors hover:text-accent disabled:opacity-60"
              >
                <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />
                {deleting ? "Wird gelöscht …" : "Rezept löschen"}
              </button>
            )}
            {deleteError && (
              <p role="alert" className="mt-1 w-full text-[13px] text-accent">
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

      <DayPickerSheet recipeId={recipe.id} open={pickerOpen} onClose={() => setPickerOpen(false)} onPicked={() => router.push("/plan")} />
      {recipe.imported && (
        <RecipeEditor key={editorKey} recipe={recipe} open={editorOpen} onClose={() => setEditorOpen(false)} aiAvailable={aiAvailable} />
      )}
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
        {(ingredient.note || ingredient.qtySuggested) && (
          <span className="block text-[13px] text-ink-3">
            {ingredient.qtySuggested && <span className="font-semibold text-ink-2">Vorschlag</span>}
            {ingredient.qtySuggested && ingredient.note && " · "}
            {ingredient.note}
          </span>
        )}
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
