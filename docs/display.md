# Daueranzeige für eine Haltestelle

In den Einstellungen der Startseite öffnet **Abfahrtstafel öffnen** die Anzeige. Eine einzelne ausgewählte Station wird übernommen. Den Stationsnamen antippen, um den Halt zu wechseln. **Anzeige** öffnet die Einstellungen. Der Zeitstempel unten lädt die Tafel neu.

## Links und Geräte

Ein Klick auf die Liniennummer zeigt nur Fahrten dieser Linie in der gewählten Richtung. Ein weiterer Klick oder **Alle Linien** hebt den Filter auf. Der Filter bleibt beim Neuladen erhalten und endet beim Stationswechsel. Das funktioniert auch ohne JavaScript.

- `/display` öffnet die zuletzt gespeicherte Station oder die Suche.
- `/display?station=900002256` öffnet Poststadion.
- `/display?station=900002256&mode=lite&theme=kindle` lädt die Schwarz-Weiß-Ansicht ohne JavaScript.
- `/display?station=900002256&theme=bsm&from=06:00&to=23:00&sleep=clock` zeigt den Standardstil der Startseite und außerhalb der Betriebszeit eine Uhr, wenn der Browser das Modul ausführen kann.

Parameter im Link haben Vorrang. Ein Cookie namens `bsm_display` speichert Station, Modus, Stil und Betriebszeit für diesen Browser unter `/display` für bis zu ein Jahr. Bei deaktivierten Cookies den Link nach dem Speichern als Lesezeichen ablegen.

Die Modi `auto` und `modern` versuchen die dynamische Aktualisierung. Kann der Browser das Modul nicht starten, bleibt die HTML-Tafel mit automatischem Neuladen verfügbar. `lite` lädt nur HTML. Die Stile `bsm` und `kindle` können in beiden Varianten verwendet werden. Bei `theme=auto` startet HTML schwarz-weiß und die dynamische Ansicht wechselt zu BSM.

## Betriebszeit und Aktualität

Die Zeitangaben gelten in Berlin. Leere oder gleiche Start- und Endzeiten bedeuten Dauerbetrieb. Auch ein Intervall über Mitternacht ist möglich. Während der Pause werden keine neuen Abfahrten abgerufen. Bei `sleep=black` bleibt die Fläche schwarz, bei `clock` zeigt sie die Uhr und bei `system` gibt die Anwendung die Bildschirmsperre frei. Ein Klick auf die Fläche öffnet die Einstellungen. Ohne Skript bleibt die Uhr aus und der Browser steuert den Ruhezustand. Die Seite kann ein schlafendes Gerät nicht wecken.

Das Zeitfenster umfasst 60 Minuten. Die Tafel lädt ungefähr einmal pro Minute. Live-Daten gelten höchstens 90 Sekunden. Abgelaufene Prognosen wechseln zum Fahrplan. Ein zuvor gemeldeter Ausfall bleibt als **Ausfall unbestätigt** sichtbar, bis eine neuere gültige Meldung vorliegt oder die Fahrt die Tafel verlässt. Bei unterbrochener Verbindung zeigt die dynamische Ansicht absolute Uhrzeiten und den letzten erfolgreichen Abruf. Bei eingefrorenen E-Ink-Bildschirmen den Zeitstempel prüfen. Ein gescheiterter Seitenaufruf ohne JavaScript kann ein manuelles Neuladen erfordern.

## Lokale Prüfung

Vorausgesetzt sind die Abhängigkeiten und Fahrplandaten aus der README. Die lokale D1-Datenbank benötigt die Tabelle für Ausfälle.

```sh
npx wrangler d1 execute bsm-berlin26-history --local --file=db/display.sql
npm run dev
```

In einem zweiten PowerShell-Fenster den lokalen Webserver starten.

```powershell
$env:PORT=3100
node tools/preview.mjs
```

[Lokale Anzeige öffnen](http://127.0.0.1:3100/display). Für die folgenden Prüfungen ein weiteres Terminal verwenden.

```powershell
npm test
node tests/display-load.mjs
node tests/display.mjs
$env:LIVE_BOARD='1'
node tests/display.mjs
```

Der Lasttest verwendet lokale Fahrplandaten, SQLite und eine simulierte Uhr. Er misst keine Cloudflare-Abrechnung. Der Browser-Test verwendet Edge mit simulierten Fahrten, mit `LIVE_BOARD=1` den lokalen Worker und dessen Datenquellen. Vor Freigabe auf einem echten Kindle und TV zusätzlich HTTPS, Schriftgröße, Bedienung per Fernbedienung, Neuladen und Aufwachen testen.

## Veröffentlichung

Vor der ersten Veröffentlichung die D1-Zieldatenbank prüfen und `db/display.sql` anwenden. Erst dann den Worker und anschließend die Website mit der Weiterleitung für `/display` veröffentlichen. Die Tabelle enthält nur Station, Fahrtschlüssel, Messzeit und Ablaufzeit. Der bestehende Cron entfernt abgelaufene Einträge stündlich. Ohne die Migration kann die Tafel keine Abfahrten anzeigen. Der statische Fahrplan wird pro Worker-Instanz begrenzt zwischengespeichert, Live-Prognosen und Geräteoptionen bleiben getrennt.
