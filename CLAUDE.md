# Projekt: QuantQuiz (Repo `mathblitz`)
Englischsprachige Kopfrechen-Web-App, statisch auf Vercel (quantquiz.vercel.app). Die vollständige Spezifikation für das aktuelle Release steht in `SPEC.md`.

## Stack & Umgebung
- Vanilla JS (klassische `<script>`-Tags, globale Module wie `Game`, `UI`, `App`), ein CSS-File (`css/style.css`), eine `index.html`. **Kein Build-Schritt, kein Framework, kein Root-`package.json`.** Das hält das Deployment trivial; wer das ändert, riskiert den Vercel-Deploy.
- Backend: Supabase (Konten, XP, Leaderboard) über `js/db.js`, Schlüssel in `js/config.js`. Der Duell-Server in `server/` (Node, Socket.io) ist deaktiviert (`DUELS_ONLINE = false`).
- Externe Skripte per CDN: supabase-js und socket.io-client (jsdelivr). Keine weiteren externen Origins hinzufügen, damit Datenschutzerklärung und Tracking unverändert stimmen.
- Schriften liegen selbst gehostet in `fonts/` (SIL OFL, Lizenztext daneben).
- Tests liegen isoliert in `tests/` (eigene `package.json`), damit Vercel das Projekt weiter als reine statische Seite sieht.
- Neue Abhängigkeiten nur für `tests/` und nur mit kurzer Begründung im Abschlussbericht.

## Befehle
- App lokal starten: `npx serve -l 3000 .` (im Repo-Root), dann http://localhost:3000
- Alle Tests: `cd tests && npm install && npx playwright install chromium && npm test`
- Einzelne Unit-Tests: `cd tests && node --test game.test.js`
- Lint/Build: gibt es nicht.

## Konventionen
- Neue und geänderte Kommentare auf Englisch (so ist der Bestand), Text in der Oberfläche auf Englisch.
- Farben, Schriften, Radien und Schatten stehen ausschließlich als Tokens im `:root` von `css/style.css`. Auch `js/share-card.js` liest sie von dort, damit das Teilen-Bild nie vom App-Design abweicht.
- `js/game.js` bleibt reine Logik ohne DOM und Timer, alles Sichtbare liegt in `js/ui.js` und `js/main.js`. So bleibt die Logik testbar.
- IDs und Klassen, die JS benutzt, nur zusammen mit dem JS ändern.
- Bei neuen oder umbenannten Dateien `sw.js` anpassen (Precache-Liste, `CACHE`-Name erhöhen), weil sonst Offline-Betrieb und Aktualisierung der Spieler brechen.
- Bewegung immer mit `prefers-reduced-motion` absichern, Bedeutung nie nur über Farbe (Kontraste nach WCAG AA, das ist im Bestand bewusst so).
- Keine Platzhalter, TODOs oder Mock-Daten im fertigen Code, weil sie unfertige Stellen verdecken.
- `supabase-*.sql`, `server/` und `js/config.js` werden in diesem Release nicht verändert.

## Arbeitsweise
- **Nie in die Produktion schreiben:** Tests laufen als Gast und blockieren alle Requests an `*.supabase.co`. Keine Konten anlegen, keine Daten an Supabase senden, nicht den Railway-Server ansprechen.
- Tests nicht abschwächen oder löschen, damit sie grün werden. Scheint ein Test falsch, melde das mit Begründung.
- Bei einer Lücke oder einem Widerspruch in der SPEC: die sinnvollste Lösung wählen und als Annahme im Abschlussbericht festhalten. Nur bei folgenschweren Fragen anhalten.
- Ein Fehler, den du findest, bekommt zuerst einen fehlschlagenden Test, dann den Fix.
- **Git:** Commit-Nachrichten ohne `Co-Authored-By`-, `Claude-Session`- oder sonstige Claude-Zeilen. Kleine, thematisch getrennte Commits auf einem Feature-Branch, nicht auf `main`.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
