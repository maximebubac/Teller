# Teller

Essensplaner für die Woche – nach Budget, Rezepten aus dem Internet und den Wochenangeboten der Supermärkte.

## Starten

Voraussetzung: [Node.js](https://nodejs.org) ab Version 22.

```bash
npm install
npm run dev
```

Dann im Browser <http://localhost:3000> öffnen (am besten in der Handy-Ansicht der Entwicklertools, 390 × 844).

## Befehle

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Entwicklungsserver |
| `npm run test` | Logik-Tests (Vitest) |
| `npm run lint` | Code-Prüfung (ESLint) |
| `npm run build` | Produktions-Build |
| `npm run check:import` | Rezept-Import gegen 10 echte Rezeptseiten testen (braucht Internet) |
| `npm run check:import -- <link>` | einen eigenen Link testen |
| `npm run check:import -- --fixtures` | dasselbe offline mit den Testseiten |
| `npm run refresh` | Angebote und Feed „Gerade viral“ jetzt aktualisieren (`-- --force` erzwingt es) |
| `npm run db:generate` | nach Änderungen an `lib/db/schema.ts` eine neue Migration erzeugen |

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
| `ANTHROPIC_API_KEY` | KI-Auswertung von Video-Beschreibungen (nur auf dem Server, nie im Browser) |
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

Die Prospekte und Apps der Supermärkte werden bewusst **nicht** ausgelesen – warum, steht in
[docs/rechtliches.md](docs/rechtliches.md).

Der Feed „Gerade viral“ entsteht mit einem Claude-Schlüssel einmal täglich per KI-Websuche: Claude sucht
aktuell beliebte Koch-Videos und Rezepte, Teller importiert sie über die offiziellen Wege (oEmbed bzw.
Rezeptseite) und zeigt nur Rezepte mit Zutaten. Ohne Schlüssel erscheinen Beispielrezepte.

Täglich automatisch: einen Zeitplaner (z. B. Vercel Cron oder `cron` auf dem Server) einmal am Tag
`GET /api/cron` mit dem Header `Authorization: Bearer <CRON_SECRET>` aufrufen lassen – oder `npm run refresh`.

## Daten

Rezepte liegen in einer SQLite-Datei unter `data/teller.db`. Sie entsteht beim ersten Start von selbst und
wird mit den Beispielrezepten gefüllt. Zum Zurücksetzen die Datei löschen. Ein anderer Ort lässt sich mit
`DATABASE_URL=file:pfad/zur/datei.db` festlegen. Einstellungen und Wochenplan speichert der Browser.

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
lib/ai            Claude-Anbindung (nur Server): Rezept aus Video-Beschreibung (Structured Outputs + Zod)
lib/sources       Rezeptquellen und ihre Schalter (RECIPE_SOURCES)
lib/db            Datenbank (Drizzle + SQLite): Schema, Migrationen, Rezept-Speicher
lib/feed          Feed „Gerade viral“ (KI-Websuche) und täglicher Abruf
lib/net           Sicherer Seitenabruf (keine internen Adressen, DNS festgenagelt, Zeit- und Größenlimit), Rate-Limit
app/api           Import, Ergänzen und Löschen von Rezepten, Angebots-Zuordnung, Preiskorrekturen
lib/mock          Beispiel-Produkte, -Preise und -Rezepte
scripts           check-import (Live-Test des Imports), refresh (täglicher Abruf von Hand)
tests/unit        Vitest; tests/fixtures: nachgebaute Rezeptseiten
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
