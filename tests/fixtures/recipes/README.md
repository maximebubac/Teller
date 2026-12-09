# Rezept-Fixtures

Nachgebaute HTML-Seiten, die die typischen Strukturen deutscher und englischer Rezeptseiten abbilden
(JSON-LD-Varianten, Microdata, OpenGraph). Texte und Rezepte sind selbst geschrieben – keine Kopien
fremder Seiten. Die echten Seiten prüft `npm run check:import` live.

| Datei | Muster |
| --- | --- |
| 01-portal-single-object | einzelnes Recipe-Objekt, HowToStep-Liste, „4 Portionen“ |
| 02-blog-graph-sections | `@graph` (Yoast/WP Recipe Maker), HowToSection, Bild-Array, VeganDiet |
| 03-top-level-array | JSON-LD als Array, Anleitung als ein Text mit Zeilenumbrüchen |
| 04-type-array-html | `@type: ["Recipe","NewsArticle"]`, HTML und Entities in Texten |
| 05-broken-json | mehrere Skripte, kaputtes JSON (Komma am Ende, roher Umbruch) |
| 06-microdata | nur Microdata, verschachtelter Autor, relatives Bild |
| 07-entities-imageobject | ImageObject, `&#8211;`-Spannen, Schritte nur mit `name` |
| 08-english | englische Einheiten (cups, tbsp), „Serves 4“, PT1H15M |
| 09-opengraph-only | keine Rezeptdaten, nur OpenGraph → „unvollständig“ |
| 10-webpage-mainentity | WebPage.mainEntity, P0DT0H40M, Spannen, Text-Array |
