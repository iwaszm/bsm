# Daten und Methodik

## Datenquellen

- [VBB-Fahrplandaten via GTFS](https://daten.berlin.de/datensaetze/vbb-fahrplandaten-via-gtfs) der VBB Verkehrsverbund Berlin-Brandenburg GmbH, [VBB-Lizenzhinweise](https://unternehmen.vbb.de/digitale-services/datensaetze), CC BY 4.0. Bearbeitet für Haltestellen, Linien, Wege und Bedienzeiten. Die geprüfte ZIP-Datei hat den SHA-256-Wert 5bf0855623e20722ce5a87fa1c152a92591dff4c3488c8afcb6fb31d55a789cd.
- [VBB GTFS Realtime](https://production.gtfsrt.vbb.de/), CC BY 4.0. Seit dem Wechsel am 31.12.2026 nur noch als Reserve vorgesehen. TripUpdates werden nach Fahrt, Betriebstag, Haltfolge und Haltestelle zugeordnet. Die angegebene Messzeit kann erheblich älter sein als der Feed. Abweichungen zur Planzeit werden in Sekunden verarbeitet.
- [ALKIS Berlin Bezirke](https://daten.berlin.de/datensaetze/alkis-berlin-bezirke-wfs-ced31d7d), Senatsverwaltung für Stadtentwicklung, Bauen und Wohnen Berlin, dl-de/zero-2-0. Die Lage der ausgewählten Haltestellen wurde anhand der Bezirksgrenzen geprüft.
- [VBB transport.rest](https://v6.vbb.transport.rest/) ist der derzeitige Dienst für Abfahrtsprognosen. Bei Ausfall oder veralteter Tafel wird BVG transport.rest angefragt. Beide sind Community-Dienste. Es wird keine persönliche VBB-Kennung verwendet. Die Rechte zur langfristigen Erfassung und Veröffentlichung abgeleiteter Statistiken sind noch zu klären.
- [BVG transport.rest](https://v6.bvg.transport.rest/api.html) über die bisherige Radar-Schnittstelle. Fahrzeuge in der Nähe werden unabhängig von den GTFS-Fahrten dargestellt. Keine Übernahme der Radarpositionen in die D1-Historie. Die Bestätigung der Nutzungsbedingungen für die Einreichung steht noch aus.
- Karten von [OpenFreeMap](https://openfreemap.org/), OpenMapTiles und [OpenStreetMap-Mitwirkenden](https://www.openstreetmap.org/copyright) (ODbL). Externe Dienste erhalten beim Abruf technisch erforderliche Verbindungsdaten. Bei Nutzung der Umkreissuche werden Koordinaten zur Suche übermittelt. Die Anwendung speichert diese nicht in der Verkehrsdatenbank.
- Oberfläche mit Vue, Bootstrap, Leaflet, MapLibre GL JS, MapLibre GL Leaflet, Axios, Font Awesome Free und Google Fonts. Bibliotheken und Schriften werden über die in web/index.html genannten Anbieter geladen. Vue, Bootstrap und Axios unter MIT, Leaflet unter BSD-2-Clause, MapLibre GL JS unter BSD-3-Clause, Font Awesome Free Icons unter CC BY 4.0, Fonts unter SIL OFL und Code unter MIT. Verbindlich sind die Lizenzen der jeweiligen Versionen.

## Warum diese Haltestellen?

Für den 4. bis 8. Januar 2027 wurden zwischen 06 und 20 Uhr pro Tag, Linie und Richtung die Abstände aufeinanderfolgender planmäßiger Abfahrten ermittelt. Bahnsteige mit derselben Berliner Haltestellennummer wurden zusammengefasst. Elf Stationen haben in diesem Fenster eine reguläre Buslinie und mindestens 90 % der Abstände betragen genau 20 Minuten. Mehrere Verkehrsmittel an einem Ort und Haltestellen in Fußweite können Alternativen bieten. Die Stichprobe ist keine repräsentative Messung ganzer Bezirke.

In Mitte dient Poststadion mit 123 und 142 als Vergleich zum bisherigen System. Seit der [Auswahl vom 01.01.2027](haltestellen.md) ergeben sich für die zwölf Stationen 5.450 Abfahrten im Prüffenster. Der Messpunkt Wirmerzeile auf der Linie 123 wird getrennt von Poststadion gezählt.

Seit dem 31.12.2026 ersetzt Sonnenscheinpfad (283) den Pilotstandort S Lichtenrade (743). In beiden Richtungen lagen Prognosen vor. 370 von 410 Abfahrtsabständen im Prüffenster betragen genau 20 Minuten. Die Tagesabfrage mit explizitem Datum enthält auch ausgeschiedene Standorte innerhalb der Aufbewahrungsfrist.

## Beobachtung und Auswertung

Jede Minute prüft der Dienst anhand des GTFS-Fahrplans, welche der zwölf Haltestellen eine ausgewählte Abfahrt zwischen zehn Minuten vor und zwei Minuten nach dem Abruf haben. Nur für diese Haltestellen werden Tafeln abgefragt. Der Vergleich nutzt Linie, Verkehrsmittel, Sollzeit und Steig oder Richtung. Mehrdeutige Treffer werden verworfen. Große Knoten können das Limit von 100 Ergebnissen überschreiten.

Die Zeit realtimeDataUpdatedAt gilt für die gesamte Tafel. Nur Tafeln mit einem Alter von höchstens 90 Sekunden kommen infrage. Das Alter einzelner Fahrzeugmessungen bleibt unbekannt. Fehlende Prognosen gelten nicht als pünktlich. Die letzte gültige Prognose belegt keine tatsächliche Abfahrt.

Je Halt, Fahrt, Betriebstag und Haltfolge zählt eine Beobachtung. Das Speicherfenster beträgt zwei Minuten vor bis zwei Minuten nach dem Abruf. Bei frischen Daten wird die prognostizierte Abfahrt zur Auswahl verwendet, sonst die Planzeit. Die Daten bleiben 30 Betriebstage in einer eigenen Tabelle. Frühere GTFS-RT-Messungen und die Daten des Vorgängers werden nicht in die Berechnung einbezogen.

Die Vergleichsgruppe besteht aus gleicher Haltestelle, Linie, Richtung und Planminute. Letzter vorausgehender Tag außer Sonntag und 7, 14, 21 und 28 Tage zuvor erhalten Gewichte 35, 35, 15, 10 und 5. Nur verfügbare Werte zählen. Die Summe wird durch die Summe gültiger Gewichte geteilt. Mindestens zwei unterschiedliche Tage und mindestens zwei Minuten absolute Abweichung vor Rundung sind für die Anzeige erforderlich.

Die Auswertung in tools/evaluate.mjs nutzt nur frühere Tage. Für dieselben Beobachtungen werden mittlere absolute Fehler in Sekunden gegenüber dem historischen Vergleich und der Planzeit ausgewiesen. Bei zu wenigen Vergleichstagen bleibt der Fehler leer. Die ersten und letzten unvollständigen Tage sind gesondert zu behandeln. Die Qualitätsschnittstelle zählt geplante, beobachtete, gültige, veraltete und ausgefallene Fahrten je Richtung. Der Nenner umfasst den ganzen Betriebstag.

## Rückmeldung

Am 30.12.2026 um 17:51 Uhr passten am Poststadion alle 16 geprüften Einträge zum Plan. Bei allen sieben noch bevorstehenden Abfahrten lag die Messung mehr als 90 Sekunden zurück. Das ist eine Momentaufnahme. Hilfreich wären archivierte Echtzeitfeeds, eindeutige Verweise auf die zugehörige Fahrplanversion und verifizierte Abfahrtszeiten. Die frühe Erprobung erlaubt noch keine Aussage über eine Verbesserung der Vorhersage.

## KI-Einsatz

OpenAI Codex unterstützte bei Quellcode, Datenprüfung, Tests und Texten. Projektziel, Auswahlverfahren, Messfenster, Anzeigeregeln und technische Grenzen wurden im Dialog festgelegt. Vor Einreichung sind die Ergebnisse, Rechte und Erklärungen durch die einreichende Person zu prüfen.
