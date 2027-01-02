# BerlinStationMonitor · Berlin 2026

[Abfahrten auf dem Smartphone](https://bsm-berlin26.vercel.app) · [Poststadion](https://bsm-berlin26.vercel.app/?station=900002256) · [Datenqualität](https://bsm-berlin26.vercel.app/api/quality)

Wie verlässlich ist die nächste Abfahrt, wenn der Bus nur alle 20 Minuten kommt? Die mobile Web-App zeigt Planzeiten für Bus, Tram, U-Bahn, S-Bahn und Regionalverkehr an Berliner Haltestellen. Unter **Favoriten** ist eine Haltestelle pro Bezirk voreingestellt. Eigene Favoriten stehen zuerst. Favoriten bleiben auf der öffentlichen Website im Browser. Gelbe Haltestellenschilder mit grünem H markieren die gespeicherten Haltestellen auf der Karte. Ein Klick öffnet den Abfahrtsmonitor für diesen Halt und ersetzt die bisherige Auswahl.

**Live** kennzeichnet eine Prognose aus einer höchstens 90 Sekunden alten Abfahrtstafel von transport.rest. Die Messzeit des einzelnen Fahrzeugs ist unbekannt. **Nur Fahrplan** bedeutet, dass es keine verwertbare aktuelle Abweichung gibt. **Ø** kennzeichnet den historischen Vergleich für eine ausgewählte Buslinie. Dieser Wert ersetzt nie die Planzeit. Die Anzeige ist keine Garantie für eine spätere Abfahrt. Das unabhängige Radar nutzt einen anderen Dienst.

[Favoriten, Datenschutz und lokaler Test der Statistik](docs/favoriten.md)

[Daueranzeige für Kindle, Tablet und TV einrichten](docs/display.md)

## Reproduzieren

Node.js 22.20 oder neuer, Python 3.12 und npm. Im Projektverzeichnis ausführen.

```sh
npm ci
python tools/update.py
npm test
npx wrangler d1 execute bsm-berlin26-history --local --file=db/schema.sql
npx wrangler d1 execute bsm-berlin26-history --local --file=db/community.sql
npm run dev -- --test-scheduled
```

Alternativ eine vorhandene VBB-Datei mit `python tools/build.py data/gtfs.zip` aufbereiten. Der erste Build braucht mehrere Minuten und temporär etwa 1 GB freien Speicher. Die erzeugten Dateien und Rohdaten sind nicht im Repository. Die Tests verwenden den Fahrplan 2026/27. Bei einem Fahrplanwechsel die Prüftage im Test auf das neue Gültigkeitsintervall setzen.

Der Worker stellt die API lokal unter Port 8787 bereit. In einer zweiten Konsole `node tools/preview.mjs` starten und http://localhost:3000 öffnen. Die lokale API liefert ohne Live-Daten Planzeiten. Für einen lokalen Testlauf der Erfassung im eigenen Testsystem die Wrangler-Route /__scheduled aufrufen. Im Produktivsystem ist diese Route nicht eingerichtet.

- [Daten, Verfahren und Grenzen](docs/methodik.md)
- [Betrieb und Tests](docs/betrieb.md)
- [Auswahl der zwölf Haltestellen](config/stations.json)
- [Begründung je Bezirk, Fahrplandaten und Quellen](docs/haltestellen.md)
- [VBB-Fahrplanversion](https://bsm-berlin26.zhangmeng43.workers.dev/api/version)

## Herkunft und Lizenz

Die mobile Oberfläche, die Kartenansicht, Favoriten und die Idee der gewichteten historischen Abweichung stammen aus [BerlinStationMonitor](https://github.com/iwaszm/BerlinStationMonitor) von iwaszm. Grundlage war der lokale Entwicklungsstand bei Commit 9aa54624d81116dfd561e13a7cab29f4bcf6accb einschließlich lokaler Änderungen. Für diesen Beitrag neu entwickelt wurden die GTFS-Aufbereitung, die Verknüpfung mit den Abfahrtstafeln von transport.rest, die Auswahl nach Bezirken, die Erfassung an zwölf Haltestellen und die getrennte Darstellung der Messqualität.

Software unter [MIT](LICENSE). Eigene Texte und Darstellungen unter [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Für Fremddaten und Bibliotheken gelten die jeweiligen Bedingungen. Keine offizielle Anwendung des VBB oder der BVG.
