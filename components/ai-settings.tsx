import { Card } from "./ui/card";
import { useTeller } from "./teller-provider";

/** KI-Bereich der Einstellungen: Zustand der Automatik oder Anleitung zum Einrichten. */
export function AiSettings() {
  const { aiAvailable, aiAutomation, weeklyAi, feed } = useTeller();
  const row = "flex min-h-[60px] items-center justify-between gap-4 px-5 py-3";
  const dot = (on: boolean) => (
    <span className={`size-2.5 shrink-0 rounded-full ${on ? "bg-save" : "bg-raised"}`} role="img" aria-label={on ? "an" : "aus"} />
  );

  if (!aiAvailable) {
    return (
      <>
        <Card className="px-5 py-4">
          <p className="text-[17px]">KI ist noch nicht eingerichtet</p>
          <p className="mt-1 text-[14px] leading-snug text-ink-2">
            Mit einem Claude-Schlüssel sucht Teller täglich nach Rezepten, die gerade viral sind, legt jede Woche neue
            Rezepte zu den Angeboten in deine Sammlung und liest Zutaten aus TikTok- und Instagram-Beschreibungen.
          </p>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[14px] leading-snug text-ink-2">
            <li>Auf console.anthropic.com ein Konto anlegen und unter „Billing“ Guthaben aufladen.</li>
            <li>Unter „API Keys“ einen neuen Schlüssel erstellen und kopieren.</li>
            <li>
              Im Teller-Ordner die Datei <code className="text-ink">.env.example</code> kopieren, die Kopie{" "}
              <code className="text-ink">.env.local</code> nennen und den Schlüssel hinter{" "}
              <code className="text-ink">ANTHROPIC_API_KEY=</code> einfügen.
            </li>
            <li>
              Teller neu starten: im Terminal <code className="text-ink">Strg + C</code>, dann{" "}
              <code className="text-ink">npm start</code>.
            </li>
          </ol>
        </Card>
        <p className="mt-2.5 px-1 text-[13px] leading-snug text-ink-3">
          Der Schlüssel bleibt auf deinem Rechner und wird nur vom Teller-Server benutzt, nie im Browser. Die KI kostet je
          nach Nutzung laufend Geld – setze in der Anthropic Console ein Ausgabenlimit.
        </p>
      </>
    );
  }

  return (
    <>
      <Card>
        <ul className="divide-y divide-line">
          <li className={row}>
            <span className="min-w-0">
              <span className="block text-[17px]">Claude-Schlüssel</span>
              <span className="block text-[13px] text-ink-3">hinterlegt (nur auf dem Server)</span>
            </span>
            {dot(true)}
          </li>
          <li className={row}>
            <span className="min-w-0">
              <span className="block text-[17px]">Automatik</span>
              <span className="block text-[13px] text-ink-3">
                {aiAutomation
                  ? "an – läuft im Hintergrund, sobald Teller geöffnet wird"
                  : "aus (TELLER_KI_AUTOMATIK=aus) – nur per Knopf oder Cron"}
              </span>
            </span>
            {dot(aiAutomation)}
          </li>
          <li className={row}>
            <span className="min-w-0">
              <span className="block text-[17px]">Gerade viral (täglich)</span>
              <span className="block text-[13px] text-ink-3">
                {feed.lastRun
                  ? `Zuletzt ${formatIso(feed.lastRun.ranOn)}: ${feed.lastRun.ok ? `${feed.lastRun.count} Rezepte` : "fehlgeschlagen"}`
                  : "noch nicht gelaufen"}
              </span>
              {feed.lastRun?.message && <span className="block text-[13px] text-ink-3">{feed.lastRun.message}</span>}
            </span>
            {dot(Boolean(feed.lastRun?.ok))}
          </li>
          <li className={row}>
            <span className="min-w-0">
              <span className="block text-[17px]">Neue KI-Rezepte (wöchentlich)</span>
              <span className="block text-[13px] text-ink-3">
                {weeklyAi
                  ? weeklyAi.ok
                    ? `Woche ab ${formatIso(weeklyAi.ranOn)}: ${weeklyAi.count} neue Rezepte`
                    : `Fehlgeschlagen ${formatIso(weeklyAi.ranOn)} – morgen neuer Versuch`
                  : "noch nicht gelaufen"}
              </span>
              {weeklyAi?.message && <span className="block text-[13px] text-ink-3">{weeklyAi.message}</span>}
            </span>
            {dot(Boolean(weeklyAi?.ok))}
          </li>
        </ul>
      </Card>
      <p className="mt-2.5 px-1 text-[13px] leading-snug text-ink-3">
        KI-Rezepte sind von Claude erdacht und als „KI-Vorschlag“ markiert. Ergebnisse erscheinen beim nächsten Öffnen.
      </p>
    </>
  );
}

function formatIso(day: string): string {
  const [y, m, d] = day.split("-");
  return `${Number(d)}.${Number(m)}.${y}`;
}
