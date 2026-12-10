"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, Share, X } from "lucide-react";
import { LIMITS } from "@/lib/app/state";
import { formatEuroCompact } from "@/lib/core/format";
import { STORE_IDS, STORE_LABEL } from "@/lib/core/stores";
import { enforcePreferences } from "@/lib/planner/optimizer";
import type { DietPreference, Preferences } from "@/lib/planner/preferences";
import { ModeChips } from "../mode-chips";
import { useInstallState } from "../pwa";
import { useTeller } from "../teller-provider";
import { Card } from "../ui/card";
import { IconButton } from "../ui/icon-button";
import { Segmented } from "../ui/segmented";
import { AiSettings } from "../ai-settings";
import { Stepper } from "../ui/stepper";

/**
 * Einstellungen (zugleich Onboarding: beim ersten Start führt die Begrüßung im Wochenplan hierher).
 */
export function SettingsScreen() {
  const router = useRouter();
  const { state, dispatch, recipes, preferences, planContext, fullPlan, recipeSources, feed } = useTeller();
  const { settings } = state;
  const [plz, setPlz] = useState(settings.plz);
  const [exclusion, setExclusion] = useState("");
  const install = useInstallState();
  // Budget, Personen, Mahlzeiten oder Budget-Nutzung geändert → beim Verlassen (egal wie) neu planen
  const planKey = `${settings.budgetCents}|${settings.persons}|${settings.lunchPortions}|${settings.meals}|${settings.budgetUse}`;
  const planKeyRef = useRef(planKey);
  useEffect(() => {
    planKeyRef.current = planKey;
  }, [planKey]);
  useEffect(() => {
    const initial = planKeyRef.current;
    return () => {
      if (planKeyRef.current !== initial) dispatch({ type: "requestReplan" });
    };
  }, [dispatch]);

  /** Plan an neue Vorlieben anpassen: unpassende Tage durch den günstigsten passenden Kandidaten ersetzen. */
  const applyPreferences = (prefs: Preferences) => {
    const adjusted = enforcePreferences(fullPlan, recipes, planContext, prefs);
    dispatch({ type: "setPlan", plan: adjusted.map((r) => r.id) });
  };

  const setDiet = (diet: DietPreference) => {
    dispatch({ type: "updateSettings", patch: { diet } });
    applyPreferences({ ...preferences, diet });
  };

  const addExclusion = (e: React.FormEvent) => {
    e.preventDefault();
    const word = exclusion.trim();
    if (word.length < 2) return;
    dispatch({ type: "addExclusion", word });
    setExclusion("");
    applyPreferences({ ...preferences, exclusions: [...preferences.exclusions, word] });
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
        <div className={row}>
          <span className="min-w-0">
            <span className="block text-[17px]">Reste fürs Mittagessen</span>
            <span className="block text-[13px] text-ink-3">Portionen extra, für den nächsten Tag</span>
          </span>
          <Stepper
            label="Reste fürs Mittagessen"
            valueText={String(settings.lunchPortions)}
            canDecrement={settings.lunchPortions > LIMITS.lunchPortions.min}
            canIncrement={settings.lunchPortions < LIMITS.lunchPortions.max}
            onDecrement={() => dispatch({ type: "updateSettings", patch: { lunchPortions: settings.lunchPortions - 1 } })}
            onIncrement={() => dispatch({ type: "updateSettings", patch: { lunchPortions: settings.lunchPortions + 1 } })}
          />
        </div>
      </Card>

      <h2 className="mt-8 mb-3 px-1 text-[15px] text-ink-2">Budget nutzen</h2>
      <Segmented
        label="Budget nutzen"
        layoutId="settings-budget-use"
        value={settings.budgetUse}
        onChange={(budgetUse) => dispatch({ type: "updateSettings", patch: { budgetUse } })}
        options={[
          { value: "ausschoepfen", label: "Ausschöpfen" },
          { value: "sparen", label: "Sparen" },
        ]}
      />
      <p className="mt-2 px-1 text-[14px] leading-snug text-ink-3">
        {settings.budgetUse === "ausschoepfen"
          ? "Teller plant bis knapp unter dein Budget – mit Fleisch, Fisch und besseren Zutaten. Zu teuer? Einfach das Budget senken."
          : "Teller plant so günstig wie möglich und lässt den Rest des Budgets übrig."}{" "}
        Änderst du Budget, Personen, Reste oder diese Wahl, rechnet Teller den Wochenplan danach neu. Reste fürs
        Mittagessen kosten mit: Teller kocht jeden Abend entsprechend mehr, Mengen und Einkaufsliste passen sich an.
      </p>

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

      <h2 className="mt-8 mb-3 px-1 text-[15px] text-ink-2">Ohne diese Zutaten</h2>
      <form onSubmit={addExclusion} className="flex items-center gap-2 rounded-[18px] bg-card py-1.5 pr-1.5 pl-5">
        <label htmlFor="exclusion" className="sr-only">
          Zutat ausschließen
        </label>
        <input
          id="exclusion"
          value={exclusion}
          maxLength={40}
          onChange={(e) => setExclusion(e.target.value)}
          placeholder="z. B. Pilze, Koriander"
          className="min-w-0 flex-1 bg-transparent py-2.5 text-[17px] placeholder:text-ink-3 focus:outline-none"
        />
        <button
          type="submit"
          aria-label="Zutat ausschließen"
          disabled={exclusion.trim().length < 2 || settings.exclusions.length >= 20}
          className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-line text-ink transition hover:bg-raised disabled:opacity-40"
        >
          <Plus size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </form>
      {settings.exclusions.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Ausgeschlossene Zutaten">
          {settings.exclusions.map((word) => (
            <li key={word}>
              <button
                type="button"
                onClick={() => dispatch({ type: "removeExclusion", word })}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-card pr-3 pl-4 text-[15px] transition-colors hover:bg-line"
                aria-label={`${word} wieder erlauben`}
              >
                ohne {word}
                <X size={14} strokeWidth={1.8} className="text-ink-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2.5 px-1 text-[13px] text-ink-3">Passende Gerichte im Plan werden automatisch ersetzt.</p>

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
      <p className="mt-2.5 px-1 text-[13px] text-ink-3">Für Penny und Kaufland sind die Normalpreise geschätzt (≈), bis Angebote oder deine Korrekturen sie ersetzen.</p>

      <Link
        href="/preise"
        className="mt-4 flex min-h-[56px] items-center justify-between rounded-card bg-card px-5 text-[17px] transition-colors hover:bg-line/60"
      >
        Preise prüfen und korrigieren
        <ChevronRight size={18} strokeWidth={1.8} className="text-ink-3" aria-hidden="true" />
      </Link>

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
        Angebote werden je Postleitzahl geladen.
      </p>

      <h2 className="mt-8 mb-3 px-1 text-[15px] text-ink-2">KI (Claude)</h2>
      <AiSettings />

      <h2 className="mt-8 mb-3 px-1 text-[15px] text-ink-2">Haushalt teilen</h2>
      <HouseholdSettings />

      <h2 className="mt-8 mb-3 px-1 text-[15px] text-ink-2">Sicherung</h2>
      <BackupInfo />
      <Logout />

      <h2 className="mt-8 mb-3 px-1 text-[15px] text-ink-2">Rezeptquellen</h2>
      <Card>
        <ul className="divide-y divide-line">
          {recipeSources.map((source) => (
            <li key={source.id} className="flex min-h-[60px] items-center justify-between gap-4 px-5 py-3">
              <span className="min-w-0">
                <span className="block text-[17px]">{source.label}</span>
                <span className="block text-[13px] text-ink-3">{source.note}</span>
                {source.id === "aiSearch" && feed.lastRun && (
                  <span className="block text-[13px] text-ink-3">
                    Letzte Suche {feed.lastRun.ranOn}: {feed.lastRun.ok ? `${feed.lastRun.count} Rezepte` : "fehlgeschlagen"}
                    {feed.lastRun.message ? ` – ${feed.lastRun.message}` : ""}
                  </span>
                )}
              </span>
              <span
                className={`size-2.5 shrink-0 rounded-full ${source.ready ? "bg-save" : "bg-raised"}`}
                role="img"
                aria-label={source.ready ? "bereit" : "nicht bereit"}
              />
            </li>
          ))}
        </ul>
      </Card>
      <p className="mt-2.5 px-1 text-[13px] text-ink-3">
        Ein- und ausschalten über die Datei .env.local (RECIPE_SOURCES, ANTHROPIC_API_KEY, META_OEMBED_TOKEN) – siehe README.
      </p>

      <h2 className="mt-8 mb-3 px-1 text-[15px] text-ink-2">Zum Home-Bildschirm</h2>
      <Card className="px-5 py-4">
        {install.kind === "installiert" && <p className="text-[17px]">Teller ist installiert.</p>}
        {install.kind === "knopf" && (
          <div className="flex items-center justify-between gap-4">
            <p className="text-[17px]">Als App installieren</p>
            <button
              type="button"
              onClick={() => void install.install()}
              className="h-11 shrink-0 rounded-full bg-ink px-5 text-[16px] font-semibold text-canvas transition-opacity hover:opacity-90"
            >
              Installieren
            </button>
          </div>
        )}
        {install.kind === "ios" && (
          <p className="text-[17px] leading-snug">
            In Safari unten auf <Share size={17} strokeWidth={1.8} className="inline align-[-2px]" aria-label="Teilen" /> tippen,
            dann „Zum Home-Bildschirm“.
          </p>
        )}
        {install.kind === "browser-menue" && (
          <p className="text-[17px] leading-snug">Im Browser-Menü „App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen.</p>
        )}
      </Card>
      <p className="mt-2.5 px-1 text-[13px] text-ink-3">
        Wochenplan und Einkaufsliste funktionieren danach auch ohne Netz, z. B. im Supermarkt-Keller.
      </p>
    </main>
  );
}

/** Wöchentliche Sicherung der Datenbank: Zustand und wo sie liegt. */
function BackupInfo() {
  const { backups } = useTeller();
  const date = (iso: string) => iso.split("-").reverse().join(".");
  return (
    <>
      <Card className="px-5 py-4">
        <p className="text-[17px]">
          {backups === null
            ? "Automatische Sicherung ist aus"
            : backups.length > 0
              ? `Zuletzt gesichert am ${date(backups[0])}`
              : "Erste Sicherung folgt beim nächsten Öffnen"}
        </p>
        <p className="mt-1 text-[14px] leading-snug text-ink-2">
          {backups === null
            ? "Eingeschaltet wird sie, indem du TELLER_SICHERUNG=aus aus der .env.local entfernst."
            : `Einmal pro Woche legt Teller eine Kopie von Rezepten, gelernten Preisen und Angeboten im Ordner data/sicherungen an. Die letzten 8 bleiben (${backups.length} vorhanden).`}
        </p>
      </Card>
      <p className="mt-2.5 px-1 text-[13px] leading-snug text-ink-3">
        Plan, Einstellungen, Vorrat und Bewertungen liegen auf diesem Gerät – mit „Haushalt teilen“ zusätzlich auf dem
        Teller-Server und damit auch in der Sicherung. Wiederherstellen: siehe README, Abschnitt „Sicherung“.
      </p>
    </>
  );
}

/** Abmelden – nur sichtbar, wenn Teller mit TELLER_PASSWORT geschützt ist. */
function Logout() {
  const { passwordProtected } = useTeller();
  if (!passwordProtected) return null;
  const logout = async () => {
    await fetch("/api/anmelden", { method: "DELETE" }).catch(() => null);
    window.location.assign("/anmelden");
  };
  return (
    <button
      type="button"
      onClick={logout}
      className="mt-4 min-h-11 w-full rounded-card bg-card px-5 text-left text-[17px] text-accent transition hover:bg-line"
    >
      Auf diesem Gerät abmelden
    </button>
  );
}

/** Plan, Liste und Vorrat mit anderen Geräten am selben Teller teilen. */
function HouseholdSettings() {
  const { household, passwordProtected } = useTeller();
  const on = household.status !== "aus";
  const time = household.lastSync?.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  const statusText: Record<typeof household.status, string> = {
    aus: "Nur auf diesem Gerät",
    verbindet: "Verbinde …",
    verbunden: `Geteilt · abgeglichen ${time ?? ""}`.trim(),
    offline: "Offline – wird nachgeholt, sobald wieder Netz da ist",
    fehler: `Abgleich gestört${household.error ? `: ${household.error}` : ""}`,
  };
  return (
    <>
      <Card className="flex min-h-[64px] items-center justify-between gap-4 px-5 py-3">
        <span className="min-w-0">
          <span className="block text-[17px]">Mit dem Haushalt teilen</span>
          <span className="block text-[13px] text-ink-3">{statusText[household.status]}</span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Mit dem Haushalt teilen"
          onClick={() => (on ? household.disable() : void household.enable())}
          className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors ${on ? "bg-save" : "bg-raised"}`}
        >
          <span
            className={`absolute left-0 top-[2px] size-[27px] rounded-full bg-white transition-transform ${on ? "translate-x-[22px]" : "translate-x-[2px]"}`}
            aria-hidden="true"
          />
        </button>
      </Card>
      <p className="mt-2.5 px-1 text-[13px] leading-snug text-ink-3">
        Alle Geräte, die dasselbe Teller öffnen und das einschalten, teilen Wochenplan, Einkaufsliste (Haken in
        Echtzeit), Vorrat, Bewertungen und Einstellungen. Ausschalten trennt nur dieses Gerät; sein Stand bleibt.
        {!passwordProtected &&
          " Läuft Teller nicht nur bei dir zu Hause, vorher TELLER_PASSWORT setzen – sonst könnte jeder mit dem Link mitlesen."}
      </p>
    </>
  );
}
