# Teller

Teller plant deine Abendessen für die Woche – nach deinem Budget, mit Rezepten aus dem Internet und den
Wochenangeboten der Supermärkte (REWE, Lidl, Aldi, Edeka, Penny, Kaufland). Am Ende bekommst du eine
Einkaufsliste, sortiert nach Laden und Gang, mit der günstigsten Route.

<p>
  <img src="docs/etappe-7/00-willkommen.png" alt="Wochenplan mit Begrüßung" width="220">
  <img src="docs/etappe-7/02-offline-liste.png" alt="Einkaufsliste, auch offline" width="220">
  <img src="docs/etappe-7/06-ki-ideen.png" alt="KI-Ideen zu den Angeboten" width="220">
</p>

## Was Teller kann

- **Wochenplan:** 1 bis 7 Abendessen, passend zu Budget, Personen und Ernährung („vegetarisch“, „ohne Pilze“).
  Jede Woche entsteht automatisch ein neuer Plan, ohne die Gerichte der letzten zwei Wochen.
  „Neu planen“ würfelt neu, „Tauschen“ ersetzt einen Tag.
- **Budget ausschöpfen:** Standardmäßig plant Teller bis knapp unter dein Budget – mit Fleisch, Fisch und
  besseren Zutaten. Zu teuer? Budget senken. Wer lieber spart, stellt „Budget nutzen“ auf „Sparen“.
- **74 eigene Rezepte** in der Teller-Sammlung (von Teller geschrieben, mit gezeichneten Teller-Bildern),
  dazu deine importierten und – mit KI – jede Woche neue.
- **Angebote:** zeigt, was diese Woche reduziert ist, und baut es bevorzugt in den Plan ein. Die echten
  Angebote deines Markts holst du jede Woche mit „Angebote übernehmen“ (KI nötig); Teller erinnert dich daran.
- **Einkaufsliste:** nach Laden und Gang sortiert, zum Abhaken – auch ohne Netz im Supermarkt.
- **Vorrat zu Hause:** Häuschen bei einem Artikel antippen = „hab ich da“, dann wird er nicht gekauft und das
  Budget sinkt. Reste von Nudeln, Dosen, Gewürzen und Tiefkühlware (abgehakt = gekauft) übernimmt Teller zur
  neuen Woche selbst, und der neue Plan bevorzugt Rezepte, die sie aufbrauchen.
- **Kassenbon (KI nötig):** Nach dem Einkauf den Bon fotografieren (Liste → „Kassenbon fotografieren“ oder
  Einstellungen → Preisbasis). Teller lernt die echten Normalpreise deines Ladens; Rabatte zählen nicht, unplausible
  Sprünge werden nicht übernommen. Rangfolge der Preise: eigene Korrektur > Kassenbon > Prospekt-Altpreis > Startwert.
- **Bewerten:** Im Rezept „Schmeckt uns“ oder „Nicht nochmal“ antippen. Lieblingsrezepte kommen öfter in den
  Plan, „Nicht nochmal“ fliegt sofort raus und wird nie wieder geplant.
- **Reste fürs Mittagessen:** Einstellungen → „Reste fürs Mittagessen“. Teller kocht dann z. B. 2 Portionen mehr,
  rechnet sie in Einkaufsliste und Budget ein und zeigt sie im Rezept an.
- **Haushalt teilen:** Plan, Einkaufsliste, Vorrat und Bewertungen auf mehreren Handys gleich halten – wer etwas
  abhakt, sieht es nach wenigen Sekunden auch auf dem anderen Gerät (siehe „Daten“).
- **Rezepte sammeln:** Link einer Rezeptseite, eines TikTok- oder Instagram-Videos einfügen (oder am Handy
  „Teilen → Teller“).
- **KI (optional):** sucht täglich, was gerade viral ist, legt jede Woche neue Rezepte zu den Angeboten in
  deine Sammlung und schlägt auf Knopfdruck 5 Rezepte vor.

Alle Preise sind Schätzungen auf Basis der Angebote und üblicher Normalpreise. Im Laden kann es abweichen.

## Loslegen – Schritt für Schritt

Du brauchst einen Computer (Windows, Mac oder Linux) und etwa 10 Minuten.

1. **Node.js installieren.** Auf <https://nodejs.org> die Version „LTS“ (mindestens 22) herunterladen und
   installieren. Prüfen: ein Terminal öffnen (Mac: Programm „Terminal“, Windows: „Eingabeaufforderung“) und
   `node -v` eingeben – es sollte z. B. `v22…` erscheinen.
2. **In den Teller-Ordner wechseln.** Im Terminal `cd ` tippen (mit Leerzeichen), den Ordner `teller` ins
   Fenster ziehen und Enter drücken.
3. **Einmalig einrichten** (lädt die benötigten Bausteine, dauert ein paar Minuten):

   ```bash
   npm install
   ```

4. **Teller bauen und starten:**

   ```bash
   npm run build
   ```

   ```bash
   npm start
   ```

5. **Öffnen:** Im Browser <http://localhost:3000> aufrufen. Beim ersten Start begrüßt dich Teller und führt
   dich zu den Einstellungen (Budget, Personen, Lieblingsläden, Postleitzahl).

Beenden: im Terminal `Strg + C`. Beim nächsten Mal reicht `npm start` (nach Updates vorher wieder
`npm run build`).

## Auf dem Handy nutzen

Teller ist eine Web-App: Sie läuft im Browser und lässt sich wie eine App auf den Home-Bildschirm legen.

- **iPhone (Safari):** Teilen-Symbol → „Zum Home-Bildschirm“.
- **Android (Chrome):** Einstellungen in Teller → „Zum Home-Bildschirm“ → „Installieren“, oder im
  Browser-Menü „App installieren“.

Danach öffnen sich Wochenplan und Einkaufsliste auch **ohne Netz** (z. B. im Supermarkt-Keller) mit dem
zuletzt geladenen Stand. Abhaken funktioniert offline; Angebote, Import und KI brauchen eine Verbindung.

Wichtig: Installieren und Offline-Betrieb erlauben Browser nur über eine sichere Verbindung (**https**) oder
auf dem eigenen Rechner (`localhost`). Wer Teller vom Handy aus nutzen will, braucht deshalb einen kleinen
Server mit https-Adresse – etwa einen Raspberry Pi oder gemieteten Server. Die Schritt-für-Schritt-Anleitung
steht in [docs/server.md](docs/server.md). Im selben WLAN über `http://<IP-des-Rechners>:3000` lässt sich
Teller zum Ausprobieren öffnen, aber nicht installieren.

**Passwortschutz:** Ist Teller außerhalb deines Rechners erreichbar, setze in `.env.local`
`TELLER_PASSWORT=…`. Dann fragt Teller einmal pro Gerät nach dem Passwort (90 Tage gültig); ohne Anmeldung
gibt es weder Seiten noch Daten. Ein neues Passwort meldet alle Geräte ab.

## Die KI einschalten (optional)

Ohne KI funktioniert alles mit der Teller-Sammlung und „Ideen der Woche“. Mit einem Schlüssel für Claude
(Anthropic) kann Teller zusätzlich Zutaten aus Video-Beschreibungen lesen und – ganz automatisch, sobald
du Teller öffnest – einmal täglich virale Rezepte suchen und einmal pro Woche neue Rezepte zu den
Angeboten in deine Sammlung legen. Die Seite wartet darauf nicht; neue Rezepte erscheinen beim nächsten
Öffnen. Den Stand zeigen die Einstellungen unter „KI (Claude)“.

1. Auf <https://console.anthropic.com> ein Konto anlegen, unter „Billing“ Guthaben aufladen und unter
   „API Keys“ einen Schlüssel erstellen. Die Nutzung wird nach Verbrauch abgerechnet (tägliche Websuche und
   wöchentliche Rezepte kosten laufend Geld); setze dort ein Ausgabenlimit.
2. Im Teller-Ordner die Datei `.env.example` kopieren und die Kopie `.env.local` nennen.
3. In `.env.local` hinter `ANTHROPIC_API_KEY=` den Schlüssel einfügen und speichern.
4. Teller neu starten (`Strg + C`, dann `npm start`).

Der Schlüssel bleibt auf deinem Rechner bzw. Server und wird nie an den Browser geschickt. Gib die Datei
`.env.local` nicht weiter. Die Automatik lässt sich mit `TELLER_KI_AUTOMATIK=aus` abschalten; dann laufen
die KI-Aufgaben nur noch über den Cron-Aufruf bzw. per Knopf.

## Häufige Fragen

**Warum stehen bei den Angeboten „Testdaten“?** Die Supermärkte bieten ihre Prospekte nicht als freie
Schnittstelle an, und das Auslesen ihrer Webseiten ist rechtlich ein Graubereich. Teller nutzt deshalb nur
erlaubte Quellen (Open Prices) oder einen Feed, den du selbst einträgst. Details: [docs/rechtliches.md](docs/rechtliches.md).

**Wo liegen meine Daten?** Rezepte und Angebote in der Datei `data/teller.db` auf deinem Rechner, Wochenplan,
Häkchen und Einstellungen im Browser. Nach außen geht nur, was für eine Funktion nötig ist: Beim Import wird
die Rezeptseite bzw. TikTok/Instagram abgerufen, und wenn du die KI nutzt, bekommt Claude die
Video-Beschreibung bzw. die Angebotsliste mit Personenzahl, Ernährung und Ausschlüssen.

**Wo sind die Video-Links hin?** Frühere Versionen zeigten Beispiel-Videos mit erfundenen Konten – die
gab es nicht wirklich. Jetzt zeigt Teller ohne KI „Ideen der Woche“ aus der eigenen Sammlung, mit KI echte
Fundstücke der täglichen Websuche (mit Link zum Original).

**Wie setze ich alles zurück?** Teller beenden, `data/teller.db` löschen und neu starten. Für Plan und
Einstellungen im Browser die Website-Daten von Teller löschen.

**Ein Rezept wurde falsch erkannt.** Auf der Rezeptseite „Bearbeiten“ tippen – eine Zutat bzw. ein Schritt
pro Zeile.

**Die Angebote sollen sich täglich selbst aktualisieren.** Siehe „Angebote und ‚Gerade viral‘“ unten
(`npm run refresh` oder ein täglicher Aufruf von `/api/cron`).

---

# Für Entwicklerinnen und Entwickler

Next.js 15 (App Router), TypeScript strict, Tailwind v4, Framer Motion, SQLite mit Drizzle, Zod für alle
Daten von außen, Vitest und Playwright. Preise immer als ganze Cent.

Entwicklungsserver: `npm run dev` (der Service Worker ist dort abgeschaltet).

## Befehle

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Entwicklungsserver |
| `npm run test` | Logik-Tests (Vitest) |
| `npm run test:e2e` | Smoke-Test im Browser (Playwright, vorher `npm run build`; Browser einmalig mit `npx playwright install chromium`) |
| `npm run lint` | Code-Prüfung (ESLint) |
| `npm run typecheck` | Typprüfung |
| `npm run build` | Produktions-Build |
| `npm run refresh` | Angebote und Feed „Gerade viral“ jetzt aktualisieren (`-- --force` erzwingt es) |
| `npm run check:import` | Rezept-Import gegen 10 echte Rezeptseiten testen (braucht Internet) |
| `npm run check:import -- <link>` | einen eigenen Link testen |
| `npm run check:import -- --fixtures` | dasselbe offline mit den Testseiten |
| `npm run db:generate` | nach Änderungen an `lib/db/schema.ts` eine neue Migration erzeugen |

## Abhängigkeiten

Zusätzlich zum Next.js-Grundgerüst, jeweils mit Begründung:

| Paket | Warum |
| --- | --- |
| `framer-motion` | Übergänge und Animationen (Vorgabe) |
| `lucide-react` | schlichte, einheitliche Icons |
| `@fontsource-variable/inter` | Schrift lokal statt von Google Fonts (Datenschutz, offline) |
| `drizzle-orm`, `@libsql/client`, `drizzle-kit` | SQLite-Datenbank mit typisiertem Schema und Migrationen (Vorgabe) |
| `zod` | Prüfung aller Daten von außen (Vorgabe) |
| `node-html-parser` | Rezeptseiten auslesen (JSON-LD, Microdata), klein und ohne Browser |
| `@anthropic-ai/sdk` | offizielles SDK für Claude: typisierte Fehler, Wiederholungen, Structured Outputs |
| `vitest`, `tsx` | Tests und TypeScript-Skripte |
| `@playwright/test` | Smoke-Test im Browser (Vorgabe); fest auf die Version der installierten Browser gepinnt |

Der Service Worker (`public/sw.js`) ist bewusst ohne Bibliothek geschrieben – er braucht nur drei Regeln.

## Rezepte importieren

Im Tab **Entdecken** einen Link zu einer Rezeptseite einfügen und **Import** tippen. Teller liest die Seite
einmal ab, übernimmt Titel, Bild-Link, Portionen, Zeit, Zutaten und Schritte und rechnet die Zutaten auf
Produkte und Preise um. Das Bild wird nur verlinkt, nie kopiert; „Original öffnen“ führt immer zur Quelle.

- Funktioniert bei Seiten mit Rezept-Auszeichnung (schema.org, fast alle großen Rezeptseiten und Blogs).
- Fehlen Zutaten oder Schritte, wird das Rezept als **unvollständig** gespeichert und nicht automatisch eingeplant.
- Zutaten ohne passendes Produkt erscheinen als „ohne Preis“ und auf der Einkaufsliste unter „Ohne Preis“.
- Salz, Öl, Gewürze usw. gelten als Vorrat und werden nicht eingekauft.

### TikTok und Instagram

Auch Links zu Koch-Videos funktionieren – oder in Android/Chrome direkt **Teilen → Teller**. Teller fragt dafür
nur die offiziellen oEmbed-Schnittstellen der Plattformen ab (Beschreibung, Creator, Vorschaubild). Es wird
nichts von den Seiten ausgelesen und kein Video heruntergeladen; „Im Video ansehen“ führt immer zum Original,
der Creator wird genannt.

- Mit einem Claude-Schlüssel (siehe unten) liest die KI Zutaten, Schritte und Portionen aus der Beschreibung.
  Fehlt eine Menge, schlägt sie eine vor – solche Mengen sind mit **Vorschlag** markiert, bis du sie mit
  „Mengen passen“ bestätigst oder anpasst. Schritte werden nie erfunden.
- Ohne Schlüssel wird nur Titel und Link übernommen; Zutaten trägst du über **Jetzt ergänzen** selbst ein.
- Instagram braucht ein Meta-App-Token. Ohne Token (oder wenn eine Plattform nicht erreichbar ist) kannst du
  die Beschreibung des Beitrags selbst einfügen.
- Jedes importierte Rezept lässt sich über **Bearbeiten** ergänzen (eine Zutat bzw. ein Schritt pro Zeile).

### Schlüssel und Schalter (`.env.local`)

Vorlage: `.env.example` nach `.env.local` kopieren. Alles ist optional.

| Variable | Wofür |
| --- | --- |
| `ANTHROPIC_API_KEY` | KI: Video-Beschreibungen, Feed „Gerade viral“, Rezeptvorschläge (nur auf dem Server, nie im Browser) |
| `ANTHROPIC_MODEL` | anderes Claude-Modell (Standard in `lib/ai/client.ts`) |
| `TELLER_KI_AUTOMATIK` | `aus` = keine KI-Aufgaben im Hintergrund beim Öffnen (Standard: an, wenn ein Schlüssel da ist) |
| `META_OEMBED_TOKEN` | Instagram-oEmbed, Format `APP_ID\|CLIENT_TOKEN` |
| `RECIPE_SOURCES` | Quellen einzeln abschalten, z. B. `web,tiktok` (Standard: alle) |
| `OFFER_PROVIDERS` | Angebotsquellen: `mock` (Testdaten, Standard), `openprices`, `feed` |
| `OFFER_FEED_URL`, `OFFER_FEED_TOKEN` | eigener Angebots-Feed (https, `{plz}` wird ersetzt) |
| `CRON_SECRET` | Passwort für den täglichen Abruf über `/api/cron` |

Den Zustand aller Quellen zeigen die Einstellungen unter „Rezeptquellen“.

## Angebote und „Gerade viral“

Teller holt Angebote höchstens einmal am Tag je Postleitzahl und speichert sie. Quellen:

- **Testdaten** (`mock`): ausgedachte Angebote, damit alles ohne Internet funktioniert.
- **Open Prices** (`openprices`): von der Community gemeldete Aktionspreise aus Open Food Facts, offene Lizenz
  (ODbL). Lückenhaft, aber legal nutzbar.
- **Eigener Feed** (`feed`): JSON im Teller-Format, z. B. von einem lizenzierten Datenanbieter.

- **Angebote übernehmen** (Angebote → „Echte Angebote übernehmen“, braucht den Claude-Schlüssel): Du öffnest
  die Angebotsseite deines Markts (z. B. Edeka Niedenstein) im eigenen Browser und gibst Teller den Inhalt –
  Text kopieren und einfügen, Screenshots oder ein Prospekt-PDF hochladen, oder per Lesezeichen „→ Teller“ mit
  einem Tipp. Die KI liest Produkte, Preise und Gültigkeit heraus; Teller prüft alles und ersetzt für diesen
  Laden die Testdaten. Den Link zur Angebotsseite merkt sich Teller und erinnert dich jede Woche, sobald die
  alten Angebote abgelaufen sind (meist montags). Kosten: ein KI-Aufruf pro Markt und Woche, mit Bildern etwas mehr.

Teller ruft die Seiten und Apps der Supermärkte **nicht selbst** ab und nutzt keine inoffiziellen
App-Schnittstellen – warum, steht in [docs/rechtliches.md](docs/rechtliches.md).

Der Feed „Gerade viral“ entsteht mit einem Claude-Schlüssel einmal täglich per KI-Websuche: Claude sucht
aktuell beliebte Koch-Videos und Rezepte, Teller importiert sie über die offiziellen Wege (oEmbed bzw.
Rezeptseite) und zeigt nur Rezepte mit Zutaten. Ohne Schlüssel erscheinen „Ideen der Woche“ aus der
Teller-Sammlung (jede Woche eine andere Auswahl).

Mit Schlüssel stößt Teller diese Aufgaben beim Öffnen selbst an. Läuft Teller auf einem Server, den lange
niemand öffnet, geht es auch per Zeitplaner: einen Zeitplaner (z. B. Vercel Cron oder `cron` auf dem Server) einmal am Tag
`GET /api/cron` mit dem Header `Authorization: Bearer <CRON_SECRET>` aufrufen lassen – oder `npm run refresh`.

## Daten

Rezepte liegen in einer SQLite-Datei unter `data/teller.db`. Sie entsteht beim ersten Start von selbst und
wird mit der Teller-Sammlung gefüllt; neue Versionen der Sammlung werden beim Start übernommen (eigene
Importe bleiben unberührt). Zum Zurücksetzen die Datei löschen. Ein anderer Ort lässt sich mit
`DATABASE_URL=file:pfad/zur/datei.db` festlegen. Einstellungen und Wochenplan speichert der Browser
(oder, wenn geteilt, zusätzlich der Haushalt auf dem Server).

### Sicherung

Einmal pro Woche legt Teller beim Öffnen (oder per `npm run refresh`) eine Kopie der Datenbank in
`data/sicherungen/teller-JJJJ-MM-TT.db` an; die letzten 8 bleiben. Sofort sichern: `npm run sicherung`.
Anderer Ordner (z. B. USB-Stick): `TELLER_SICHERUNG_ORDNER=/mnt/usb/teller` in `.env.local`. Abschalten:
`TELLER_SICHERUNG=aus`.

Wiederherstellen: Teller beenden (`Strg + C`), `data/teller.db` umbenennen (z. B. in `teller-alt.db`), die
gewünschte Sicherung nach `data/teller.db` kopieren, Teller wieder starten.

### Haushalt teilen

Einstellungen → „Haushalt teilen“ → Schalter „Mit dem Haushalt teilen“. Das erste Gerät legt den Haushalt an
(mit seinem Plan), jedes weitere tritt bei und übernimmt dessen Plan, Liste, Vorrat und Bewertungen. Danach
gleichen die Geräte alle paar Sekunden über den Teller-Server ab; Änderungen, die ohne Netz entstehen, werden
nachgereicht. Ändern zwei Geräte gleichzeitig dasselbe, gewinnt das zuletzt abgleichende. Gespeichert wird der
Haushalt in `data/teller.db` (und damit auch in den Sicherungen). Alle Geräte müssen denselben Teller-Server
öffnen – also Teller auf einem Rechner laufen lassen, der immer an ist ([docs/server.md](docs/server.md)), und
unbedingt `TELLER_PASSWORT` setzen.

## Aufbau

```
app/              Routen: plan, angebote, entdecken, liste, rezepte/[id], onboarding
components/       UI-Bausteine (ui/) und Screens (screens/)
lib/core          Typen, Läden, Formatierung (Cent → „62,40 €“), Datum
lib/planner       Preis-Auswertung je Einkaufsmodus, Bewertungsfunktion, Optimierer, Gewichte (config.ts)
lib/offers        Angebots-Schema (Zod), Quellen, Matching, täglicher Abruf mit Cache
lib/prices        Produktkatalog, Startpreise, Preisbasis (Rangfolge Korrektur > Altpreis > Startwert)
lib/data          Lädt Rezepte, Preise und Angebote für die Oberfläche
lib/recipes       Import: Extraktion (JSON-LD, Microdata, OpenGraph), Social-Import, Zutaten-Parser, Ergänzen
lib/social        oEmbed-Adapter für TikTok und Instagram
lib/ai            Claude-Anbindung (nur Server): Rezept aus Video-Beschreibung, Rezeptvorschläge (Structured Outputs + Zod)
lib/sources       Rezeptquellen und ihre Schalter (RECIPE_SOURCES)
lib/db            Datenbank (Drizzle + SQLite): Schema, Migrationen, Rezept-Speicher
lib/feed          Feed „Gerade viral“ (KI-Websuche), „Ideen der Woche“, täglicher Abruf, KI-Hintergrundaufgaben
lib/net           Sicherer Seitenabruf (keine internen Adressen, DNS festgenagelt, Zeit- und Größenlimit), Rate-Limit
app/api           Import, Ergänzen, Löschen und KI-Vorschläge für Rezepte, Angebots-Zuordnung, Preiskorrekturen, Cron
lib/mock          Teller-Sammlung (Rezepte), Test-Produkte und -Preise
scripts           check-import (Live-Test des Imports), refresh (täglicher Abruf von Hand)
tests/unit        Vitest; tests/fixtures: nachgebaute Rezeptseiten
tests/e2e         Playwright-Smoke-Test der Hauptabläufe
public/sw.js      Service Worker (Offline-Plan und -Liste), public/icons: App-Icons
docs/etappe-*     Screenshots
```

## Stand

Etappe 1: alle Screens mit Mock-Daten. Die Laden-Chips rechnen Budget, Ersparnis, Rezeptpreise und
Einkaufsliste echt neu (günstigste Kombination aus max. 2 Läden bzw. genau ein Laden).

Etappe 2: Datenbank und Rezept-Import per Link inkl. Zutaten-Parser (Mengen, Brüche, Spannen, Einheiten,
Synonyme, Vorrat), „Meine Rezepte“, Löschen importierter Rezepte und Ausschlüsse („ohne Pilze“) in den
Einstellungen.

Etappe 3: Preisbasis je Laden mit Quelle und Datum (Startwerte, Altpreise aus Prospekten, eigene Korrekturen
unter Einstellungen → „Preise prüfen und korrigieren“), Angebots-Schnittstelle mit Zod-Prüfung, MockProvider,
Matching mit Sicherheitswert (unsichere Treffer erst nach Bestätigung), Abruf höchstens einmal täglich je PLZ.

Etappe 4: Planer mit gewichteter Bewertungsfunktion (`lib/planner/config.ts`: Budget, Angebote, geteilte Zutaten,
Reste, Läden, Abwechslung) und Optimierer (Greedy mit lokaler Verbesserung) für beide Einkaufsmodi; „Neu planen“,
„Tauschen“, „Günstigere Rezepte vorschlagen“ und Ernährung/Ausschlüsse nutzen ihn.

Etappe 5: Social-Import (TikTok/Instagram über oEmbed, KI-Extraktion mit Mengenvorschlägen), Rezepte ergänzen,
„Teilen → Teller“ (Web Share Target), Feed „Gerade viral“ mit Preis je Portion im aktuellen Einkaufsmodus,
Läden, Angebotszahl und „+ Plan“.

Etappe 6: echte Angebotsquellen (Open Prices, eigener JSON-Feed) neben den Testdaten, Feed „Gerade viral“
per täglicher KI-Websuche mit Cache (`/api/cron`, `npm run refresh`), rechtliche Einordnung in
`docs/rechtliches.md`. Hinweis: Der sichere Seitenabruf verbindet sich direkt mit der geprüften IP-Adresse
und nutzt daher keinen HTTP-Proxy.

Etappe 7: PWA (App-Icons, Installieren-Hinweis, Service Worker: Wochenplan und Einkaufsliste funktionieren
offline), KI-Rezeptvorschläge zu den Angeboten der Woche, Begrüßung beim ersten Start, Playwright-Smoke-Test,
diese Anleitung.

Danach: Teller-Sammlung mit 74 eigenen Rezepten (statt Beispielen mit erfundenen Video-Links), Budget
ausschöpfen oder sparen, automatischer Wochenplan mit Abwechslung über zwei Wochen, gezeichnete
Teller-Bilder, KI-Automatik (tägliche Viral-Suche, wöchentliche KI-Rezepte) mit Status in den Einstellungen.

### Bekannte Grenzen

- Ohne übernommenen Prospekt oder eigene Angebotsquelle zeigt Teller **Testdaten**. Echte Wochenangebote
  kommen über „Angebote übernehmen“ (ein Schritt pro Woche, nicht vollautomatisch) oder einen lizenzierten Feed.
- „Angebote übernehmen“ ist mit nachgebildeten KI-Antworten getestet, nicht mit einem echten Edeka-Prospekt
  (edeka.de sperrt Abrufe aus der Entwicklungsumgebung). Nach der ersten Übernahme die Preise kurz prüfen.
- Die Anbindungen an Open Prices, TikTok/Instagram-oEmbed und die Claude-API sind mit nachgebildeten Antworten
  getestet. Beim ersten echten Einsatz bitte einmal prüfen (`npm run refresh -- --force`, ein Import, ein Vorschlag).
- Gelöschte Rezepte zeigen die „Nicht gefunden“-Seite, aber mit HTTP-Status 200 statt 404 (siehe TODO in
  `app/rezepte/[id]/page.tsx`).
