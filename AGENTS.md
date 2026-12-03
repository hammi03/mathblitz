# AGENTS.md – verbindliche Regeln für alle Coding-Agenten (Claude Code, Codex, andere)

Projekt: **QuantQuiz** (Repo `hammi03/mathblitz`, früher „MathBlitz“; das ist dasselbe Produkt). Englischsprachige Kopfrechen-App. Web-Version: www.getquantquiz.com (seit 2026-12-03; quantquiz.vercel.app läuft parallel). Ziel ist Version 1.0 als App für iOS und Android über Capacitor.

Ab hier verbindlich: `MASTER_PROMPT.md` (Auftrag), `docs/PRODUCT_SPEC.md` (Umfang 1.0), `ROADMAP.md` (Sprints/Arbeitspakete), `docs/DECISIONS.md` (Entscheidungen). Laufender Stand: `docs/HANDOFF.md`.

## Stack & Umgebung
- Vanilla JS mit klassischen `<script>`-Tags und globalen Modulen (`Game`, `UI`, `App` …), ein CSS-File (`css/style.css`), eine `index.html`. **Web-Root ohne Build-Schritt, ohne Framework, ohne Root-`package.json`**, damit der Vercel-Deploy trivial bleibt.
- Werkzeuge mit eigener `package.json` liegen in Unterordnern: `tests/` (Tests, Lint, Typecheck) und ab Sprint 5 `mobile/` (Capacitor).
- Backend: Supabase (Konten, Spielsessions, XP, Leaderboards) über `js/db.js`. Der öffentliche Anon-Schlüssel steht in `js/config.js`. **Privilegierte Schlüssel (service_role) gehören nie in Repo oder Client.**
- Duell-Server `server/` (Node, Socket.io) ist für 1.0 deaktiviert (`DUELS_ONLINE = false`). Der Code bleibt erhalten.
- Schriften liegen selbst gehostet in `fonts/` (SIL OFL). Keine neuen externen Origins ohne Eintrag in `docs/DECISIONS.md` und Prüfung der Datenschutzerklärung.

## Befehle
- App lokal: `npx serve -l 3000 .` im Repo-Root, dann http://localhost:3000
- Einmalig: `cd tests && npm install && npx playwright install chromium`
- Alle Prüfungen: `cd tests && npm run check`. Das sind `lint` (ESLint über das ganze Repo), `typecheck` (tsc --checkJs der Logik- und Datenmodule) und `test` (node:test und Playwright).
- Einzeln: `npm run lint`, `npm run typecheck`, `npm test`, `node --test game.test.js`

## Code-Konventionen
- Kommentare und UI-Texte auf Englisch, Projektdokumente auf Deutsch.
- `js/game.js` und die reinen Logikmodule bleiben ohne DOM und Timer, damit sie testbar bleiben. Alles Sichtbare liegt in `js/ui.js` und `js/main.js`.
- Farben, Schriften, Radien und Schatten stehen nur als Tokens im `:root` von `css/style.css`. Auch `js/share-card.js` liest sie dort.
- IDs und Klassen, die JS benutzt, nur zusammen mit dem JS ändern.
- Neue oder umbenannte Web-Dateien: `sw.js` anpassen (Precache-Liste, `CACHE`-Version erhöhen).
- Bewegung immer mit `prefers-reduced-motion` absichern. Bedeutung nie nur über Farbe (Kontraste nach WCAG AA).
- Keine Platzhalter, TODOs oder Mock-Daten im ausgelieferten Code.
- Datenbankänderungen nur als versionierte Migration in `supabase/migrations/` mit Regressionstest. Die alten `supabase-*.sql` bleiben als Historie.

## Arbeitsweise
- **Nie in die Produktion schreiben ohne Owner-Freigabe:** Die Tests laufen als Gast und blockieren `*.supabase.co`. Keine Konten anlegen, keine Daten an Supabase senden, keine Migration live einspielen, nicht den Railway-Server ansprechen. Lesende Prüfungen der Live-DB (Advisors, Schema) sind erlaubt.
- **Kein Push, kein Deployment, keine Store-Einreichung, keine kostenpflichtigen Dienste** ohne ausdrückliche Owner-Freigabe (Budget derzeit 0 €).
- Ein gefundener Fehler bekommt zuerst einen fehlschlagenden Test, dann den Fix.
- Tests nicht abschwächen, nicht still überspringen, keine bedeutungslosen Assertions. Ist ein Test falsch, das mit Begründung melden. Externe Prüfungen, die nicht laufen konnten, heißen **NOT RUN**.
- Pro Arbeitspaket nach dem Lauf von `npm run check` ein lokaler Commit, klein und thematisch. Arbeitsbranch: `release/1.0` (nicht `main`).
- **Git:** keine destruktiven Operationen (kein `reset --hard`, kein Force-Push, kein Löschen fremder Branches). Commit-Nachrichten ohne `Co-Authored-By`-, `Claude-Session`- oder sonstige KI-Zeilen.
- Nach jedem Sprint `ROADMAP.md`, `docs/DECISIONS.md` und `docs/HANDOFF.md` aktualisieren.
- Stoppen und den Owner fragen nur bei: Produkt- oder Architekturentscheidung, Kosten, Änderungen an Produktionssystemen, wesentlichem Release-Blocker, Design-Abnahme, Änderung des genehmigten Umfangs.
- Bei Lücken oder Widersprüchen: die sinnvollste Lösung wählen und als Annahme in `docs/DECISIONS.md` festhalten.
- Unabhängige Prüfung: Der Agent `spec-reviewer` (`.claude/agents/spec-reviewer.md`) prüft gegen `docs/PRODUCT_SPEC.md`. Wer Code geschrieben hat, gibt ihn nicht selbst frei.
