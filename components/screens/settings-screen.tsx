"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChevronLeft } from "lucide-react";
import { LIMITS } from "@/lib/app/state";
import { formatEuroCompact } from "@/lib/core/format";
import { STORE_IDS, STORE_LABEL } from "@/lib/core/stores";
import { RECIPES, RECIPE_BY_ID } from "@/lib/mock/recipes";
import { comparableCost } from "@/lib/planner/evaluate";
import { enforceDiet, type DietPreference } from "@/lib/planner/swap";
import { ModeChips } from "../mode-chips";
import { useTeller } from "../teller-provider";
import { Card } from "../ui/card";
import { IconButton } from "../ui/icon-button";
import { Segmented } from "../ui/segmented";
import { Stepper } from "../ui/stepper";

/**
 * Einstellungen (zugleich Onboarding-Inhalte).
 * TODO(Etappe 2): geführtes Erst-Onboarding in Schritten und Ausschlüsse („ohne Pilze“).
 */
export function SettingsScreen() {
  const router = useRouter();
  const { state, dispatch, priceOf } = useTeller();
  const { settings } = state;
  const [plz, setPlz] = useState(settings.plz);

  const setDiet = (diet: DietPreference) => {
    const plan = state.plan.map((id) => RECIPE_BY_ID.get(id)!);
    const adjusted = enforceDiet(plan, RECIPES, diet, (r) => comparableCost(priceOf(r)));
    dispatch({ type: "updateSettings", patch: { diet } });
    dispatch({ type: "setPlan", plan: adjusted.map((r) => r.id) });
  };

  const row = "flex min-h-[64px] items-center justify-between gap-4 px-5 py-3";

  return (
    <main className="px-5 pb-16">
      <div className="pt-[calc(env(safe-area-inset-top)+44px)]">
        <IconButton icon={ChevronLeft} label="Zurück" onClick={() => router.push("/plan")} />
      </div>
      <header className="pt-5 pb-6">
        <p className="label-caps text-ink-2">Teller einrichten</p>
        <h1 className="mt-1.5 text-title">Einstellungen</h1>
      </header>

      <Card className="divide-y divide-line">
        <div className={row}>
          <span className="text-[17px]">Wochenbudget</span>
          <Stepper
            label="Wochenbudget"
            valueText={formatEuroCompact(settings.budgetCents)}
            canDecrement={settings.budgetCents > LIMITS.budgetCents.min}
            canIncrement={settings.budgetCents < LIMITS.budgetCents.max}
            onDecrement={() => dispatch({ type: "updateSettings", patch: { budgetCents: settings.budgetCents - LIMITS.budgetCents.step } })}
            onIncrement={() => dispatch({ type: "updateSettings", patch: { budgetCents: settings.budgetCents + LIMITS.budgetCents.step } })}
          />
        </div>
        <div className={row}>
          <span className="text-[17px]">Personen</span>
          <Stepper
            label="Personen"
            valueText={String(settings.persons)}
            canDecrement={settings.persons > LIMITS.persons.min}
            canIncrement={settings.persons < LIMITS.persons.max}
            onDecrement={() => dispatch({ type: "updateSettings", patch: { persons: settings.persons - 1 } })}
            onIncrement={() => dispatch({ type: "updateSettings", patch: { persons: settings.persons + 1 } })}
          />
        </div>
        <div className={row}>
          <span className="text-[17px]">Abendessen pro Woche</span>
          <Stepper
            label="Abendessen pro Woche"
            valueText={String(settings.meals)}
            canDecrement={settings.meals > LIMITS.meals.min}
            canIncrement={settings.meals < LIMITS.meals.max}
            onDecrement={() => dispatch({ type: "updateSettings", patch: { meals: settings.meals - 1 } })}
            onIncrement={() => dispatch({ type: "updateSettings", patch: { meals: settings.meals + 1 } })}
          />
        </div>
      </Card>

      <h2 className="mt-8 mb-3 px-1 text-[15px] text-ink-2">Ernährung</h2>
      <Segmented
        label="Ernährung"
        layoutId="settings-diet"
        value={settings.diet}
        onChange={setDiet}
        options={[
          { value: "alles", label: "Alles" },
          { value: "vegetarisch", label: "Vegetarisch" },
          { value: "vegan", label: "Vegan" },
        ]}
      />

      <h2 className="mt-8 mb-3 px-1 text-[15px] text-ink-2">Lieblingsläden</h2>
      <div className="flex flex-wrap gap-2.5" role="group" aria-label="Lieblingsläden">
        {STORE_IDS.map((store) => {
          const active = settings.favoriteStores.includes(store);
          return (
            <button
              key={store}
              type="button"
              aria-pressed={active}
              onClick={() => dispatch({ type: "toggleFavorite", store })}
              className={`h-11 rounded-full px-5 text-[16px] font-semibold transition-colors duration-200 ${
                active ? "bg-ink text-canvas" : "bg-card text-ink-2 hover:bg-line"
              }`}
            >
              {STORE_LABEL[store]}
            </button>
          );
        })}
      </div>
      <p className="mt-2.5 px-1 text-[13px] text-ink-3">Für Penny und Kaufland sind die Preise vorerst geschätzt.</p>

      <h2 className="mt-8 mb-3 px-1 text-[15px] text-ink-2">Einkaufen bei</h2>
      <ModeChips layoutId="settings-mode" />

      <h2 className="mt-8 mb-3 px-1 text-[15px] text-ink-2">Postleitzahl</h2>
      <Card className="px-5">
        <label htmlFor="plz" className="sr-only">
          Postleitzahl
        </label>
        <input
          id="plz"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={5}
          value={plz}
          onChange={(e) => {
            const next = e.target.value.replace(/\D/g, "").slice(0, 5);
            setPlz(next);
            if (next.length === 5) dispatch({ type: "updateSettings", patch: { plz: next } });
          }}
          className="h-14 w-full bg-transparent text-[17px] tabular-nums focus:outline-none"
          aria-describedby="plz-hint"
        />
      </Card>
      <p id="plz-hint" className="mt-2.5 px-1 text-[13px] text-ink-3">
        Für regionale Wochenangebote (ab Etappe 6 mit echten Quellen).
      </p>
    </main>
  );
}
