# Betrieb

## Veröffentlichung

Vor jedem Einsatz das Konto, die D1- und R2-Bindungen und die Domain prüfen. Forks benötigen eigene Ressourcen und einen eigenen Worker-Namen. Keine Zugangsdaten ins Repository schreiben. Die Produktionsdatenbank des Vorgängers wird nicht benötigt.

1. Die Dateien unter assets mit tools/build.py erzeugen. Vor einer Aktualisierung die Downloadquelle und die Gültigkeit kontrollieren. Fehlgeschlagene Builds nicht veröffentlichen.
2. D1 mit db/schema.sql und danach db/community.sql initialisieren. Für die lokale Variante den Befehl aus der README verwenden. Für die Freigabe erst die Bindung in wrangler.toml prüfen.
3. Den Worker mit npm run deploy veröffentlichen. Das Workers-Assets-Binding liefert die statischen Fahrplanfragmente intern aus. Mit REALTIME_SOURCE = "community" bleiben die R2-Schreibvorgänge aus. Nur beim Rückwechsel zu GTFS-RT gilt folgendes. Die vier rotierenden Versionen mit je acht R2-Teilen begrenzen den Platzbedarf. Der Zeiger latest wird erst nach dem letzten Schreibvorgang geändert.
4. Vercel veröffentlicht web. Die Rewrites in vercel.json leiten die API an den Worker. Nach Änderungen npm test und node tests/mobile.mjs ausführen. BROWSER_CHANNEL und URL können den Testbrowser und die Basisadresse überschreiben.
5. Die letzte funktionsfähige Worker-Version und das Vercel-Deployment für einen Rollback festhalten. Bei Fehlern den letzten stabilen Stand getrennt für API und Web wiederherstellen und die Bindungen kontrollieren.

## Kontrollen

- /api/health liefert den letzten erfolgreichen Abruf, Feed-Zeit und Fehlerzahl. /api/quality?day=20270105 zeigt die Werte je Standort und Richtung. /api/pilot listet die zwölf Stationen. /api/version nennt den Fahrplanstand.
- Nach 24 Stunden CPU-Zeit, Arbeitsspeicher, R2-Operationen und D1-Zeilen kontrollieren. Nur bei GTFS-RT kommen R2-Schreibvorgänge hinzu. 43.200 Abrufe pro 30 Tage mit neun R2-Schreibvorgängen ergeben 388.800 Schreibvorgänge für den Echtzeitindex. Das erneute Speichern aktualisierter Messungen und die Bereinigung verursachen zusätzliche D1-Kosten.
- Für einen lokalen Rücktest die Ausgabe von npx wrangler d1 execute bsm-berlin26-history --remote --command "SELECT * FROM community_observation" --json als UTF-8-Datei reports/observations.json sichern. Danach node tools/evaluate.mjs reports/observations.json ausführen. Keine Kontakte, Tokens oder personenbezogenen Daten exportieren.
- Die UI ist deutsch und englisch. Auch bei abgelehnter Ortung sind Suche und Stationsliste nutzbar. Tests mit Edge in mobiler Emulation ersetzen keine Prüfung auf echten Geräten.
- Bei transport.rest zeigt /api/health unter trips die Anzahl abgefragter Stationen, unter updates die zugeordneten Meldungen und unter feed_at den ältesten verwendeten Tafelzeitpunkt. Die Tabelle community_health ist getrennt von health. Bei Ausfällen bleibt der Fahrplan verfügbar. Die bestehende Referenzanwendung wird nicht umkonfiguriert.

## Spätere Erweiterungen

Nach vier Wochen die Prognosequalität erneut prüfen. In einer zweiten Phase kann die Nachfrage pro Haltestelle anhand aggregierter Favoritenzahl bewertet werden. Die [Favoritenstatistik](favoriten.md) läuft nur im lokalen Test. Im öffentlichen Betrieb werden keine Favoriten erfasst. Die Historie wird nicht automatisch erweitert. Optimierungen für ältere Geräte und Kindle folgen gesondert.
