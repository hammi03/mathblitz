# Übergabe – QuantQuiz (Claude Code ⇄ Codex ⇄ andere Agenten)

**Zuletzt aktualisiert:** 2026-12-03 · **Sprint 0 und Sprint 1 abgeschlossen**, als Nächstes Sprint 2. Branch `release/1.0`.

Verbindlich: `AGENTS.md`, `MASTER_PROMPT.md`, `docs/PRODUCT_SPEC.md`, `ROADMAP.md`, `docs/DECISIONS.md`. Befunde: `docs/audits/SPRINT_0_INVENTORY.md` (Matrix B-01–B-28 mit Status).

## Aktueller Stand

| Sprint | Commits | Inhalt |
|---|---|---|
| 0 ✅ | `d9c229c`, `d201cdc`, `efa8f9a` | Notizen gesichert, Tooling (`npm run check`), Projektdokumente, `.vercelignore` |
| 1 ✅ | `1f200c6`, `423cdd0`, Docs-Commit | Mathe-Engine `js/questions.js` mit Invarianten- und Paritätstests; gewertete Runden ohne Pause (B-02) |

- **Produktion:** Web `a397a72` auf Vercel (unverändert). Supabase-Projekt **pausiert** (B-09, extern).
- **Budget:** 0 € ausgegeben. Kein Push, kein Deploy.

## Teststand (2026-12-03, Sprint-1-Abschluss)

`cd tests && npm run check`, tatsächlich ausgeführt:
- `lint`: 0 Befunde (ESLint über `js/`, `sw.js`, `server/`, `tests/`)
- `typecheck`: 0 Fehler (config, questions, game, daily, bot-duel, db, sound, analytics)
- `test`: **93/93 bestanden**, 0 fehlgeschlagen, 0 übersprungen
- Gegenproben: Der Paritätstest erkennt 3 von 3 Mutationen (Server-Bereich, SQL-Bereich, Daily-Mix). Der B-02-Browser-Test ist auf dem alten Code rot. Ohne das Schließen des Dialogs am Rundenende ist er ebenfalls rot.
- **NOT RUN:** Integrationstests gegen echte Supabase (DB pausiert, D-011); manuelle Prüfung auf Geräten (ab Sprint 5).

## Sprint-1-Bericht (Kurzfassung)

- **Erledigt:** WP1.1–WP1.5.
- **Behobene Defekte:** B-01 (Generator-Duplikate), B-02 (Pause in gewerteten Runden: Score abgelehnt bzw. falsche Zeit; bestätigt per rotem Test), B-05 (falsche Kommentare).
- **Kein Defekt:** B-23 (150 Server-Aufgaben reichen sicher). B-28 (`parseInt`-Lücke war durch den Eingabefilter nicht erreichbar).
- **Neu gefunden:** B-27 (Minus-Taste im Numpad) → WP4.5.
- **Risiken:** Die gewertete Logik ist nur gegen die Fake-Supabase getestet. Das Verhalten von `submit_game` selbst prüft Sprint 3 lokal (PGlite) und, nach Reaktivierung, live.
- **GO Sprint 2:** ja. Rein lokal, keine externen Abhängigkeiten. Die Daily-Vereinheitlichung (WP2.4) braucht die RPC aus WP3.1; WP2.4 wird deshalb mit WP3.1 zusammen umgesetzt (Reihenfolge in Sprint 2/3 angepasst).

## Nächste Schritte

1. Sprint 2: WP2.1 Lifecycle-Matrix und robuster Speicher (B-26) → WP2.2 Zen-Finish → WP2.3 Pause bei Hintergrund (nur Training) → WP2.5 Community-Flag → WP2.6 Regelzeilen → WP2.4 zusammen mit WP3.1.
2. Owner, parallel: Supabase reaktivieren (nötig ab WP3.2), SMTP-Option wählen, Bundle-ID und Markenprüfung (vor WP5.1).

## Offene externe Blocker

Supabase pausiert · SMTP/Redirect-URLs · Bundle-ID und Marke · Codemagic-Konto und App-Store-Connect-Integration · Google-Play-Konto (25 $) und geschlossener Test · Datenschutzerklärung für die App · echte Testgeräte.

## Hinweise für den nächsten Agenten

- Die App sind klassische Skripte in einem globalen Scope. Neue Module brauchen einen `<script>`-Tag in der richtigen Reihenfolge, einen Eintrag in `sw.js` (Precache und `CACHE`-Version, derzeit v16), in den ESLint-Globals (`tests/eslint.config.js`) und, wenn reine Logik, in `tests/tsconfig.json`.
- `loadModule()` (`tests/helpers.js`) lädt `js/questions.js` automatisch vor dem jeweiligen Modul. Werte aus dem vm-Sandbox haben eine fremde Array-Prototype: vor `deepEqual` per JSON kopieren (siehe `plain()` in `tests/questions.test.js`).
- Angemeldete Abläufe testen: `signedIn(app, { rpc: {...} })` vor `page.goto` aufrufen; `app.log.rpc` enthält alle RPC-Aufrufe.
- graphify indexiert weder CSS noch SQL. Nach Codeänderungen `graphify update .`.
