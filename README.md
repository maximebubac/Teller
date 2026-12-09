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

## Aufbau

```
app/              Routen: plan, angebote, entdecken, liste, rezepte/[id], onboarding
components/       UI-Bausteine (ui/) und Screens (screens/)
lib/core          Typen, Läden, Formatierung (Cent → „62,40 €“), Datum
lib/planner       Preis-Auswertung je Einkaufsmodus, Tauschen, Konfiguration
lib/offers        Angebots-Schema, Provider-Interface, MockProvider
lib/recipes       Link-Erkennung (später: JSON-LD-Import, oEmbed)
lib/mock          Beispiel-Produkte, -Preise und -Rezepte (Etappe 1)
tests/unit        Vitest
docs/etappe-1     Screenshots
```

## Stand

Etappe 1: alle Screens mit Mock-Daten. Die Laden-Chips rechnen Budget, Ersparnis, Rezeptpreise und
Einkaufsliste echt neu (günstigste Kombination aus max. 2 Läden bzw. genau ein Laden).
