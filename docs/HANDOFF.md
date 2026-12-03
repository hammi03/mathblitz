# Übergabe – QuantQuiz (Claude Code ⇄ Codex ⇄ andere Agenten)

**Zuletzt aktualisiert:** 2026-12-03 · **Sprint 0 abgeschlossen**, Sprint 1 als Nächstes. Branch `release/1.0`.

Verbindlich: `AGENTS.md`, `MASTER_PROMPT.md`, `docs/PRODUCT_SPEC.md`, `ROADMAP.md`, `docs/DECISIONS.md`. Befunde: `docs/audits/SPRINT_0_INVENTORY.md`.

## Aktueller Stand

- **Sprint 0 (✅):** Bestandsaufnahme, Owner-Entscheidungen E1–E13, Dokumentation, Tooling.
  - `d9c229c`: Projektnotizen ins Repo, `spec-reviewer` als Agent, `.gitignore`
  - `d201cdc`: `npm test` repariert (Node 22), ESLint über das ganze Repo, tsc-Check
  - Docs-Commit (siehe `git log`): `AGENTS.md`, `MASTER_PROMPT.md`, `ROADMAP.md`, `docs/*`, `.vercelignore`
- **Produktion:** Web `a397a72` auf Vercel (unverändert). Supabase-Projekt **pausiert** (B-09, extern).
- **Budget:** 0 € ausgegeben. Kein Push, kein Deploy.

## Teststand (2026-12-03, Sprint-0-Abschluss)

`cd tests && npm run check`:
- `lint`: 0 Befunde (23 Dateien: `js/`, `sw.js`, `server/`, `tests/`)
- `typecheck`: 0 Fehler (config, game, daily, bot-duel, db, sound, analytics)
- `test`: 72/72 bestanden, 0 übersprungen

## Nächste Schritte

1. Sprint 1 laut `ROADMAP.md`: WP1.1 gemeinsames Fragenmodul → WP1.2 Parität → WP1.3 Parser → WP1.4 Invarianten → WP1.5 gewertete Sessions ohne Pause.
2. Owner, parallel: Supabase reaktivieren (nötig ab WP3.2), SMTP-Option wählen, Bundle-ID und Markenprüfung (vor WP5.1).

## Offene externe Blocker

Supabase pausiert · SMTP/Redirect-URLs · Bundle-ID und Marke · Codemagic-Konto und App-Store-Connect-Integration · Google-Play-Konto (25 $) und geschlossener Test · Datenschutzerklärung für die App · echte Testgeräte.

## Hinweise für den nächsten Agenten

- Die App sind klassische Skripte in einem globalen Scope. Neue Module brauchen einen `<script>`-Tag in der richtigen Reihenfolge, einen Eintrag in `sw.js` (Precache und `CACHE`-Version) und einen Eintrag in den ESLint-Globals bzw. in `tests/tsconfig.json`.
- Die Tests laden Logikmodule über `vm` (siehe `tests/game.test.js`, `tests/helpers.js`).
- graphify indexiert weder CSS noch SQL.
