# Übergabe – QuantQuiz (Claude Code ⇄ Codex ⇄ andere Agenten)

**Zuletzt aktualisiert:** 2026-12-03 · **Sprints 0–2 abgeschlossen**, als Nächstes Sprint 3 (Sprint-Gate: Owner-Freigabe). Branch `release/1.0`.

Verbindlich: `AGENTS.md`, `MASTER_PROMPT.md`, `docs/PRODUCT_SPEC.md`, `ROADMAP.md`, `docs/DECISIONS.md`. Befunde: `docs/audits/SPRINT_0_INVENTORY.md` (B-01–B-31 mit Status). Testabdeckung pro Modus: `docs/QA_CHECKLIST.md` A.1.

## Aktueller Stand

| Sprint | Commits | Inhalt |
|---|---|---|
| 0 ✅ | `d9c229c`, `d201cdc`, `efa8f9a` | Notizen gesichert, Tooling (`npm run check`), Projektdokumente, `.vercelignore` |
| 1 ✅ | `1f200c6`, `423cdd0`, `8ef081d`, `5aab193` | Mathe-Engine `js/questions.js` mit Invarianten- und Paritätstests; gewertete Runden ohne Pause (B-02) |
| 2 ✅ | `38b6432`, `03125f6`, `4d67156`, `1ebf9f5`, `f943cce`, `a1a8b68`, `a0628bc`, `cf58c9e`, Docs-Commit | Lifecycle-Matrix, robuster Speicher, Zen-Finish, Hintergrund-Pause, Community-Flag, Regelzeilen |

- **Produktion:** Web `a397a72` auf Vercel (unverändert). Supabase-Projekt **pausiert** (B-09, extern).
- **Budget:** 0 € ausgegeben. Kein Push, kein Deploy.

## Teststand (2026-12-03, Sprint-2-Abschluss)

`cd tests && npm run check`, tatsächlich ausgeführt:
- `lint` 0 Befunde · `typecheck` 0 Fehler · `test` **123/123** bestanden, 0 fehlgeschlagen, 0 übersprungen
- Gegenproben auf dem Code vor Sprint 2: 18 neue Tests rot (B-30, B-26, B-31, Zen, Hintergrund, Community-Flag, Regeln). Grün blieben Bestandsabläufe (gewertete Sprint/Daily, Give up) und L-26, das prüft, dass gewertete Runden im Hintergrund *nicht* pausieren.
- **NOT RUN:** Integrationstests gegen echte Supabase (DB pausiert, D-011) · Geräteprüfung (ab Sprint 5) · `spec-reviewer` für Sprint 2 (unabhängiges Audit nach Sprint 6 geplant; auf Wunsch vorher).

## Nächste Schritte

1. Sprint 3 nach Freigabe. Zuerst die lokalen Teile: PGlite-Testumgebung für `supabase-security.sql`, Migrationen `supabase/migrations/` für Kontolöschung (WP3.3) und öffentliche Daily-RPC (WP3.1, zusammen mit WP2.4), Streak-Zeitmodell UTC (B-04).
2. Owner: Supabase reaktivieren (nötig für WP3.2 und alle Live-Prüfungen), SMTP-Option wählen, Bundle-ID und Markenprüfung (vor WP5.1).

## Offene externe Blocker

Supabase pausiert · SMTP/Redirect-URLs · Bundle-ID und Marke · Codemagic-Konto und App-Store-Connect-Integration · Google-Play-Konto (25 $) und geschlossener Test · Datenschutzerklärung für die App · echte Testgeräte.

## Hinweise für den nächsten Agenten

- Klassische Skripte in einem globalen Scope. Neue Module brauchen einen `<script>`-Tag in der richtigen Reihenfolge, einen Eintrag in `sw.js` (Precache und `CACHE`-Version, derzeit v16), in den ESLint-Globals (`tests/eslint.config.js`) und, wenn reine Logik, in `tests/tsconfig.json`. Neue Konstanten in `config.js` ebenso in die ESLint-Globals.
- `loadModule()` lädt `js/questions.js` automatisch vor dem jeweiligen Modul. Werte aus dem vm-Sandbox vor `deepEqual` per JSON kopieren (`plain()` in `questions.test.js`).
- Angemeldete Abläufe: `signedIn(app, { rpc, rest })` vor `page.goto`; `failRpc(status)` für Fehler; `app.log.rpc` enthält alle RPC-Aufrufe. Browser-Hintergrund: `goBackground`/`comeBack` in `lifecycle.test.js`.
- In Playwright-Assertions keine `ElementHandle` an `assert.equal` geben: `node:assert` serialisiert sie und läuft aus dem Speicher. `locator(...).count()` benutzen.
- graphify indexiert weder CSS noch SQL. Nach Codeänderungen `graphify update .`.
