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
| `npm run db:generate` | nach Änderungen an `lib/db/schema.ts` eine neue Migration erzeugen |

## Rezepte importieren

Im Tab **Entdecken** einen Link zu einer Rezeptseite einfügen und **Import** tippen. Teller liest die Seite
einmal ab, übernimmt Titel, Bild-Link, Portionen, Zeit, Zutaten und Schritte und rechnet die Zutaten auf
Produkte und Preise um. Das Bild wird nur verlinkt, nie kopiert; „Original öffnen“ führt immer zur Quelle.

- Funktioniert bei Seiten mit Rezept-Auszeichnung (schema.org, fast alle großen Rezeptseiten und Blogs).
- Fehlen Zutaten oder Schritte, wird das Rezept als **unvollständig** gespeichert und nicht automatisch eingeplant.
- Zutaten ohne passendes Produkt erscheinen als „ohne Preis“ und auf der Einkaufsliste unter „Ohne Preis“.
- Salz, Öl, Gewürze usw. gelten als Vorrat und werden nicht eingekauft.
- TikTok- und Instagram-Links kommen in Etappe 5.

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
lib/recipes       Import: Extraktion (JSON-LD, Microdata, OpenGraph), Zutaten-Parser, Zuordnung zu Produkten
lib/db            Datenbank (Drizzle + SQLite): Schema, Migrationen, Rezept-Speicher
lib/net           Sicherer Seitenabruf (keine internen Adressen, Zeit- und Größenlimit), Rate-Limit
app/api           Import- und Lösch-Schnittstelle für Rezepte
lib/mock          Beispiel-Produkte, -Preise und -Rezepte
scripts           check-import (Live-Test des Imports)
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
