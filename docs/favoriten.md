# Favoriten auf der Karte

Die öffentliche Website speichert die Favoritenliste unter `bvg_fav_stations` im Browser. Sie enthält Haltestellennummer, Namen, Typ und Koordinaten. Ein gelbes H-Schild öffnet dieselbe Einzelauswahl wie die Favoritenliste. Eine zuvor angezeigte zweite Station entfällt. Das Hinzufügen und Entfernen von Sternen verändert weder die Ansicht noch die laufende Routenanzeige. Fehlen Koordinaten, fragt die App über die normale Haltestellensuche die Nummer ab.

Die zwölf Haltestellen der Bezirke werden einmalig hinter den eigenen Favoriten ergänzt. Bereits vorhandene Stationen werden nicht doppelt hinzugefügt. Entfernte Einträge bleiben nach einem Neustart entfernt. Automatisch hinzugefügte Haltestellen zählen nicht zur Statistik. Erst nach Entfernen und erneutem manuellen Speichern gelten sie als eigene Favoriten.

Bei der Umstellung vom 01.01.2027 ersetzt die App nur noch vorhandene, automatisch angelegte Einträge der vier gewechselten Bezirke. Persönliche Favoriten bleiben erhalten. Ist das neue Ziel bereits gespeichert, entfällt der alte Vorgabeeintrag. Wurde die Vorgabe gelöscht, wird kein Ersatz hinzugefügt.

## Statistik im lokalen Test

Die Statistik ist auf die lokale Testumgebung beschränkt. Es gibt keine öffentliche Abfrage der Zahlen. Im Test ist die Statistik bei aktivierter Testkonfiguration standardmäßig eingeschaltet. Frühere Favoriten werden nur nach ausdrücklicher Bestätigung übernommen. Die Entscheidung lässt sich in den Einstellungen erneut aufrufen. Ablehnen schließt alte Favoriten auch nach erneutem Einschalten aus. Eine spätere bewusste Neuanlage zählt als neuer Favorit.

Die Anwendung überträgt pro Haltestelle eine eigene zufällige 128-Bit-Kennung, die Haltestellennummer, den gewünschten Zustand, eine Versionsnummer und die Versandzeit. In D1 stehen nur die Haltestellennummer, der Hash der Kennung, die Version und der Zustand. Die Tabelle enthält weder IP-Adressen noch GPS-Koordinaten oder eine haltestellenübergreifende Gerätekennung. Das ist keine Garantie für Anonymität. Infrastrukturprotokolle sind separat zu prüfen.

Aktive Einträge haben kein Ablaufdatum. Beim Abschalten bleiben die lokalen Sterne erhalten. Ausstehende Rücknahmen werden nach Wiederherstellung der Verbindung oder beim nächsten Öffnen versucht. Vor dem Löschen von Browserdaten die Rücknahme abwarten. Ohne die lokale Kennung kann ein Eintrag dauerhaft stehen bleiben. Die Zahl ist kein Maß für eindeutige Personen. Sie dient lediglich als Hinweis für die manuelle Auswahl weiterer Messstationen.

## Lokale Prüfung

Für isolierte Browserprofile und eine kurzlebige lokale D1-Instanz `node tests/favorite-map.mjs` ausführen. Der Test nutzt Edge und liest die lokal gebauten Fahrplandaten. `npm test` prüft zusätzlich die Zustandsübergänge und die Schreibschnittstelle.

Für die manuelle Prüfung nach dem GTFS-Build in einer lokalen Testumgebung ausführen.

```sh
npx wrangler d1 execute bsm-berlin26-history --local --file=db/schema.sql
npx wrangler d1 execute bsm-berlin26-history --local --file=db/community.sql
npx wrangler d1 execute bsm-berlin26-history --local --file=db/favorites.sql
npx wrangler dev --local --ip 127.0.0.1 --port 8787 --var FAVORITE_ORIGIN:http://127.0.0.1:3000
```

In einer zweiten Konsole `node tools/preview.mjs` starten. Genau http://127.0.0.1:3000 öffnen. Die Synchronisierung benötigt Web Locks und Web Crypto. Ohne Web Locks bleibt die lokale Karte nutzbar. Mit der zusätzlichen Option `--var FAVORITE_PAUSED:1` pausieren neue Einträge. Rücknahmen bleiben möglich.

Nur für die Administration in D1 ausführen.

```sql
SELECT station_id, favorites FROM favorite_counts
ORDER BY favorites DESC, station_id;
```

Die Abfrage lässt sich über `npx wrangler d1 execute bsm-berlin26-history --local --command "SELECT * FROM favorite_counts ORDER BY favorites DESC"` ausführen. Stationsnamen stehen in den GTFS-Stammdaten. Die 30-Tage-Bereinigung der Verspätungen berührt diese Tabellen nicht.

## Schutz und Freigabe

Der Worker akzeptiert nur POST mit JSON vom konfigurierten lokalen Ursprung. Er prüft Haltestellen beim Hinzufügen, die Größe bis 512 Byte und maximal 60 Versuche pro Minute je IP und Worker-Instanz. Eine Antwort mit Status 204 bestätigt die Verarbeitung und verrät keine Zahlen. Bei Wiederholungen gewinnt die höhere Version. Über zehn Minuten alte Anfragen werden abgewiesen. Zurückgezogene Einträge werden sofort aus der Zählung genommen. Ihre Versionssperre wird bei der nächsten Schreiboperation nach 24 Stunden entfernt.

Eine öffentliche Freigabe benötigt eine gesonderte Entscheidung. Vorher Einwilligung und Speichergrundlage klären, Datenschutzhinweise und Protokollierung prüfen, ein verteiltes Anfragelimit vorsehen und die lokale Sperre auf Client und Server gezielt anpassen. Bis dahin wird die Statistik nicht in die Produktionsdatenbank migriert. Die Karte funktioniert unabhängig davon.
