# Datenquellen – rechtliche Einschätzung

Stand: Dezember 2026. Keine Rechtsberatung, sondern die Abwägung, nach der Teller gebaut ist. Vor einem
öffentlichen Betrieb sollte jemand mit Rechtskenntnis drüberschauen.

Wichtig vorab: In der Entwicklungsumgebung war der direkte Zugriff auf die Seiten der Händler und Plattformen
gesperrt. `robots.txt` und Nutzungsbedingungen konnten daher **nicht live abgerufen** werden; die Einschätzung
stützt sich auf eine Websuche und die veröffentlichten Dokumentationen. Vor Inbetriebnahme bitte selbst prüfen.

## Angebote der Supermärkte

| Quelle | Weg | Einschätzung | In Teller |
| --- | --- | --- | --- |
| REWE, Lidl, Aldi, Edeka, Penny, Kaufland (Webseiten/Apps) | Prospekte und Angebotsseiten auslesen | Keine offene Schnittstelle. Die REWE-App ist laut Nutzungsbedingungen nur für private Zwecke gedacht. Es gibt inoffizielle Scraper Dritter – ob die Händler das erlauben, ist nicht belegt. **Graubereich**, dazu Datenbankschutz (§ 87b UrhG) bei systematischer Übernahme. | **Nicht umgesetzt.** |
| Angebots-Portale (z. B. Prospekt-Apps) | Partner-Schnittstelle mit Vertrag | Sauber, aber nur mit Vertrag/Lizenz. Öffentliche Bedingungen waren nicht auffindbar. | Über den **JSON-Feed** (`OFFER_FEED_URL`) anschließbar, sobald ein Vertrag besteht. |
| Open Prices (Open Food Facts) | Offizielle offene API | Offene Daten unter ODbL, Quellenangabe nötig. Gemeldete Preise inkl. Aktionspreis-Kennzeichen. Abdeckung in Deutschland noch dünn, Gültigkeit unbekannt. | **Umgesetzt** (`openprices`), Quelle wird genannt. Feldnamen live noch nicht geprüft (Netz gesperrt). |
| Eigene Eingabe | Prospekt von Hand übernehmen, Preise korrigieren | Unproblematisch (private Nutzung). | Preiskorrekturen unter Einstellungen; JSON-Feed für eigene Listen. |
| Testdaten | – | – | **Standard** (`mock`). |

## Rezepte

- **Rezeptseiten:** Einzelner Abruf auf Nutzerwunsch, Auswertung der schema.org-Auszeichnung, die Seiten genau
  dafür bereitstellen. Bild nur verlinkt, Quelle immer verlinkt. Für den privaten Gebrauch vertretbar; Zutatenlisten
  sind in der Regel nicht urheberrechtlich geschützt, Fotos und ausführliche Beschreibungstexte schon – darum keine
  Kopie von Bildern.
- **TikTok / Instagram:** Nur die offiziellen oEmbed-Schnittstellen (TikTok ohne Schlüssel, Instagram über eine
  Meta-App mit „oEmbed Read“). Kein Scraping, kein Video-Download. Creator wird genannt, das Video bleibt beim
  Anbieter. Meta verlangt für Instagram-oEmbed eine registrierte App und die Einhaltung der Plattformrichtlinien.
- **„Gerade viral“ per KI-Websuche:** Claude liefert nur Links und eine kurze Begründung; Inhalte holt Teller über
  die beiden Wege oben. Die Begründung („2 Mio. Aufrufe“) ist nicht überprüft und wird als „laut Websuche“ angezeigt.
- **Instagram-Hashtag-Suche:** Würde ein Business-Konto und App-Review voraussetzen – **nicht umgesetzt**.

## KI

Beschreibungen von Videos werden zur Auswertung an die Claude-API (Anthropic) geschickt – nur auf dem Server,
nur wenn ein Schlüssel hinterlegt ist. Für Rezeptvorschläge gehen die Angebotsliste, Personenzahl, Ernährung,
Ausschlüsse und die Titel vorhandener Rezepte mit. Name, Postleitzahl oder andere persönliche Daten werden nicht
übertragen. Vorgeschlagene Rezepte sind von der KI erdacht und als „KI-Vorschlag“ gekennzeichnet.

Die KI-Automatik (tägliche Viral-Suche, wöchentliche KI-Rezepte) läuft auf dem Server, sobald Teller geöffnet
wird. Für die Wochenrezepte gehen nur die Angebotsliste und die Titel vorhandener Rezepte mit – Ernährung und
Ausschlüsse liegen im Browser und werden dafür nicht übertragen (der Planer filtert danach). Abschaltbar mit
`TELLER_KI_AUTOMATIK=aus`.

## Bilder

Mitgelieferte Rezepte zeigen eine von Teller gezeichnete Illustration, die aus den Zutaten berechnet wird.
Fremde Fotos werden nicht kopiert: Importierte Rezepte verlinken das Bild der Quelle direkt (es wird vom
Browser bei der Quelle geladen, nicht auf dem Teller-Server gespeichert).
