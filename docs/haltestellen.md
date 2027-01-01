# Warum diese zwölf Haltestellen?

Stand 1. Januar 2027 · BerlinStationMonitor

Wir wählen je Berliner Bezirk einen Ort, an dem Pendlerinnen und Pendler die nächste Abfahrt und deren historische Abweichung vergleichen können. Bei einem 20-Minuten-Takt sind wenige Minuten für die Entscheidung relevant, wann man losgeht. Die Auswahl ist eine gezielte Stichprobe. Sie erlaubt keine Rangfolge der Bezirke.

[Datentabelle mit Monatswerten, Koordinaten und früheren Stationen](haltestellen-2027-01.csv) · [Aktive Stations-IDs](../config/stations.json) · [Erfassung und Prognose](methodik.md)

## Auswahl und Abwägung

Wir prüfen zuerst den Bezirk, die Bedienung in beiden Richtungen und den Takt. An elf Stationen entfallen mindestens 90 % der betrachteten Abstände auf genau 20 Minuten. Poststadion ist der bestehende Vergleichsort mit zwei Linien. Für einen Wechsel bevorzugen wir unter den geeigneten Kandidaten Linien mit höherer Unpünktlichkeit und höherer mittlerer Auslastung als bisher. Es gibt keinen gewichteten Gesamtscore.

Die Spalten **20 min** und **Abfahrten** beziehen sich auf die Haltestelle im fünftägigen Prüffenster. **U** ist der mittlere Anteil unpünktlicher Abfahrten der gesamten Linie 2024, **A** ihre mittlere Auslastung 2023. Alle Prozentwerte sind gerundet.

| Bezirk | Haltestelle | Linie | Abfahrten | 20 min | U | A | Grund für die Auswahl |
|---|---|---|---:|---:|---:|---:|---|
| Mitte | Poststadion | 142 | 410 | 78,8 % | 16,89 % | 15 % | Referenz für den bisherigen Monitor und die erste historische Prognose. |
| Mitte | Poststadion | 123 | 420 | 92,7 % | 11,47 % | 19 % | Vergleich zweier Linien am selben Ort. |
| Charlottenburg-Wilmersdorf | Wirmerzeile | 123 | 420 | 92,7 % | 11,47 % | 19 % | Dieselbe Linie wie in Mitte an einem zweiten Messpunkt. |
| Spandau | Pausiner Str. | 130 | 415 | 92,6 % | 7,18 % | 14 % | Vergleich mit einer pünktlicheren Linie. Die X36 an der Bürgerablage erreicht nur 335 von 410 Intervallen im 20-Minuten-Takt. |
| Steglitz-Zehlendorf | Hochbergweg | 184 | 420 | 100 % | 17,63 % | 21 % | Höchste Auslastung der Auswahl bei durchgehendem 20-Minuten-Takt. |
| Tempelhof-Schöneberg | Sonnenscheinpfad | 283 | 420 | 90,2 % | 9,81 % | 18 % | Seit dem Wechsel von 743 am 31.12.2026 mit Prognosen für beide Richtungen erprobt. |
| Neukölln | Am Rudower Waldrand | 744 | 420 | 100 % | 14,07 % | 14 % | Gleichmäßiger Takt mit höherer Unpünktlichkeit als bei der ebenfalls gleichmäßig verkehrenden 893. |
| Reinickendorf | Welzower Steig | 120 | 430 | 90,5 % | 18,33 % | 15 % | Größter U-Wert der neuen Auswahl. Beide Linienindikatoren liegen über denen der 220. |
| Friedrichshain-Kreuzberg | Tamara-Danz-Str. | 300 | 420 | 90,2 % | 13,99 % | 15 % | Höhere Werte als bei der 347 bei weiterhin überwiegendem 20-Minuten-Takt. |
| Pankow | Zepernicker Str. | 893 | 420 | 100 % | 9,93 % | 12 % | Regelmäßiger Vergleichsfall. Die 250 an der Tschaikowskistr. hat im Median nur zehn Minuten Abstand. |
| Lichtenberg | Leuenberger Str. | 294 | 420 | 95,1 % | 13,47 % | 7 % | Fall mit geringer Auslastung und dennoch deutlicher Unpünktlichkeit. Die 194 an der Michiganseestr. fährt im Median alle zehn Minuten. |
| Marzahn-Hellersdorf | Ohserring | 197 | 415 | 92,6 % | 12,97 % | 20 % | Hohe Nachfrage und zusätzliche amtliche Daten für 2025 und 2026. |
| Treptow-Köpenick | Hoernlestr. | X69 | 420 | 92,7 % | 16,34 % | 18 % | Expressbus mit doppelt so hoher Auslastung wie die bisherige 190. Die ebenfalls geeignete 166 lag bei 13 % Auslastung. |

## Wechsel am 01.01.2027

| Bisher | Neu | U vorher → nachher | A vorher → nachher | Zugeordnete Prognosen bei der Vorprüfung |
|---|---|---:|---:|---:|
| Waldseeweg · 220 | Welzower Steig · 120 | 10,43 → 18,33 % | 10 → 15 % | 9 |
| Modersohnstr. · 347 | Tamara-Danz-Str. · 300 | 8,05 → 13,99 % | 11 → 15 % | 5 |
| Bentschener Weg · 192 | Ohserring · 197 | 5,32 → 12,97 % | 13 → 20 % | 8 |
| Köpenicker Str./Innovationspark · 190 | Hoernlestr. · X69 | 4,18 → 16,34 % | 9 → 18 % | 9 |

Bei der Vorprüfung am Abend des 01.01.2027 lieferte v6.vbb.transport.rest für alle vier neuen Stationen Treffer in beiden Richtungen. Abfragefenster 100 Minuten, Tafelalter 9 bis 10 Sekunden, Zuordnung über [community.js](../workers/community.js). Dies war eine Momentaufnahme. Die laufende Erfassung bleibt auf den Nahbereich der Abfahrt beschränkt. Die Historie beginnt je neuer Stations-ID ohne Übertragung alter Messwerte. Für den Vergleich ganzer Tage den Umstellungstag auslassen. Frühere Beobachtungen unterliegen weiter der regulären Aufbewahrung von 30 Betriebstagen.

## Nachweise und Grenzen

1. **Fahrplan und Standort.** [VBB GTFS über Berlin Open Data](https://daten.berlin.de/datensaetze/vbb-fahrplandaten-via-gtfs), VBB Verkehrsverbund Berlin-Brandenburg GmbH, CC BY 4.0, bearbeitet. SHA-256 der ZIP-Datei siehe [Methodik](methodik.md). Koordinaten der Stationsgruppe gegen [ALKIS Berlin Bezirke](https://daten.berlin.de/datensaetze/alkis-berlin-bezirke-wfs-ced31d7d) geprüft, dl-de/zero-2-0. Alle zwölf Punkte liegen im angegebenen Bezirk.
2. **Takt.** 04.–08.01.2027, täglich 06:00 bis vor 20:00 Uhr, Ortszeit Berlin. Nur gültige Verkehrstage nach Kalender und Ausnahmen. Je Station, Linie, Richtung und Tag aufeinanderfolgende Sollzeiten innerhalb des Fensters vergleichen. Anteil = Intervalle von 1.200 Sekunden geteilt durch alle Intervalle. Insgesamt 5.450 Abfahrten an 13 Stations-Linien-Kombinationen. [Test der Auswahl](../tests/board.test.mjs).
3. **U.** [Abgeordnetenhaus Berlin, 19/21316, Anlage 1, S. 15–17](https://pardok.parlament-berlin.de/starweb/adis/citat/VT/19/SchrAnfr/S19-21316.pdf#page=15). 100 % abzüglich des ungewichteten Mittels der zwölf Monatsquoten zur Pünktlichkeit. Die CSV enthält die jeweilige PDF-Seite und die ursprünglichen zwölf Pünktlichkeitsquoten in Prozent. Monatliche Bezugsgrößen fehlen. [Vertragsdefinition, 19/15670, S. 2](https://pardok.parlament-berlin.de/starweb/adis/citat/VT/19/SchrAnfr/S19-15670.pdf#page=2) mit Toleranz von 90 Sekunden vor bis 210 Sekunden nach Plan. U umfasst auch Abweichungen wie zu frühe Abfahrten. Daraus lassen sich weder reine Verspätungsquoten noch Verspätungsminuten an einem Halt bestimmen.
4. **A.** [Abgeordnetenhaus Berlin, 19/18700](https://pardok.parlament-berlin.de/starweb/adis/citat/VT/19/SchrAnfr/S19-18700.pdf), Antwort vom 15.04.2024, Fragen 1, 3 und 5, Bus, Spalte 2023. Werte aus der [veröffentlichten Abschrift](https://archiv.berliner-verkehr.de/2024/04/16/bvg-auslastung-von-bus-strassenbahn-und-u-bahn-aus-senat/). Hochrechnung Montag bis Freitag über den Tag und den gesamten Linienweg. Absolute Fahrgastzahlen und Einsteiger pro Station sind daraus nicht ableitbar.
5. **Ergänzung zur 197.** [19/24960](https://pardok.parlament-berlin.de/starweb/adis/citat/VT/19/SchrAnfr/S19-24960.pdf#page=3) ergibt für 2025 nach gleicher Rechnung 16,36 % U. [20/10036 vom 18.11.2026](https://pardok.parlament-berlin.de/starweb/adis/citat/VT/20/SchrAnfr/S20-10036.pdf#page=5) beschreibt hohe Nachfrage und Gelenkbuseinsatz. Der Vergleich aller Linien verwendet einheitlich 2024 für U und 2023 für A.

Die Werte dokumentieren die Entscheidung zu diesem Zeitpunkt. Linienführungen und Nachfrage können sich ändern. Die historischen Linienwerte fließen weder in die Live-Anzeige noch in die Berechnung der stationsbezogenen Prognose ein. Für eine spätere Neubewertung sind je Richtung die Abdeckung frischer Prognosen und der Vorhersagefehler gegenüber dem Fahrplan gesondert zu prüfen.
