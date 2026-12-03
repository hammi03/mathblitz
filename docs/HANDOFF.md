# Übergabe – QuantQuiz (Claude Code ⇄ Codex ⇄ andere Agenten)

**Zuletzt aktualisiert:** 2026-12-03 · **Sprints 0–3 abgeschlossen**, als Nächstes Sprint 4 (Sprint-Gate: Owner-Freigabe). Branch `release/1.0`.

Verbindlich: `AGENTS.md`, `MASTER_PROMPT.md`, `docs/PRODUCT_SPEC.md`, `ROADMAP.md`, `docs/DECISIONS.md`. Befunde: `docs/audits/SPRINT_0_INVENTORY.md` (B-01–B-36 mit Status). Testabdeckung pro Modus: `docs/QA_CHECKLIST.md` A.1, Sicherheit und Backend nach Testebene: A.2.

## Aktueller Stand

| Sprint | Commits | Inhalt |
|---|---|---|
| 0 ✅ | `d9c229c`, `d201cdc`, `efa8f9a` | Notizen gesichert, Tooling (`npm run check`), Projektdokumente, `.vercelignore` |
| 1 ✅ | `1f200c6`, `423cdd0`, `8ef081d`, `5aab193` | Mathe-Engine `js/questions.js` mit Invarianten- und Paritätstests; gewertete Runden ohne Pause (B-02) |
| 2 ✅ | `38b6432`, `03125f6`, `4d67156`, `1ebf9f5`, `f943cce`, `a1a8b68`, `a0628bc`, `cf58c9e`, `dcde076` | Lifecycle-Matrix, robuster Speicher, Zen-Finish, Hintergrund-Pause, Community-Flag, Regelzeilen |
| 3 ✅ | `7a98438`, `1f6e693`, `29b6dab`, `e468cb6`, `5b746d9`, `3b1f9e8`, `d8975c6`, `916b09a`, Review-Fix-Commit | PGlite-SQL-Tests; Gast-Daily = Server-Set (WP2.4); Kontolöschung; Namensfilter und Melden; UTC-Tagesziel; Auth-Fehler, Timeouts, Abmelden offline; Rechte-Inventar |

- **Produktion:** Web `a397a72` auf Vercel (unverändert). Supabase `luigbtlwavsdlzdbtbot` am 2026-12-03 kostenfrei reaktiviert, ACTIVE_HEALTHY. **Die drei Migrationen sind live** (D-025), Live-Sicherheitsproben T00–T33 grün und zurückgerollt. Keep-alive-Workflow auf `main` (`acb4a22`, D-026), einziger Push bisher; kein Vercel-Build dafür. Eigene Domain: Produktion zusätzlich unter **https://www.getquantquiz.com** (D-029); Auth-Mails über Resend von `noreply@getquantquiz.com`, live getestet (D-030).
- **Budget:** 0 € ausgegeben. Kein Push, kein Deploy.

## Teststand (2026-12-03, Sprint-3-Abschluss)

`cd tests && npm run check`, tatsächlich ausgeführt:
- `lint` 0 Befunde · `typecheck` 0 Fehler · `test` **177/177** bestanden, 0 fehlgeschlagen, 0 übersprungen (Sprint 2: 123)
- Nach Ebene getrennt (`docs/QA_CHECKLIST.md` A.2): **SQL lokal** (PGlite, `sql.test.js` S-01–S-72, `usernames.test.js` U-04) · **Mock** (Browser gegen Fake-Supabase: `account.test.js` A-xx, `lifecycle.test.js` L-30–L-44) · **Live**: nur lesend (Advisors ohne ERROR, Grants/Policies/Funktionen abgeglichen, Namenskonflikte 0, betroffene Bestandsnamen 0 von 5).
- Gegenproben: Alle neuen Browser- und SQL-Tests zu B-03, B-04, B-10, B-22, B-32–B-34 waren auf dem Code davor rot (A-03 ist ein Schutztest und war vorher schon grün).
- Unabhängige Prüfung: `spec-reviewer` über `dcde076..916b09a`, kein Muss-Befund; 5 Soll-Befunde behoben (B-37–B-40, S-72 prüft jetzt den ganzen Zustand), S-52 präzisiert. Offen als Hinweise: Gast-Daily nutzt das Datum des Geräts statt `shared.date`; kein Ladehinweis während der Gast-Daily-Anfrage; Abmelde-Knopf ohne Ladezustand (Sprint 4, Design).
- **Live (2026-12-03, nach Owner-Freigabe):** Rechte-Inventar wie S-70/S-71, Advisors ohne ERROR, Proben T00–T33 (`supabase/live-probes.sql`) alle wie erwartet, danach Zählstände unverändert.
- **NOT RUN:** Abläufe über Supabase-Auth/PostgREST mit echten Konten (Registrierung, Mails, Löschen in der App; braucht SMTP) · Auth-Konfiguration (per MCP nicht lesbar; Redirects und Passwortlänge laut Owner gesetzt, D-027) · Geräteprüfung (ab Sprint 5).

## Nächste Schritte

1. Sprint 4 nach Freigabe (Arcade Night, Numpad, Screenshots, 🛑 visuelle Abnahme E8). B-29 und B-27 gehören dazu. Neu zu prüfen in der Abnahme: Kontoknopf (Rang + Name) oben rechts, „Delete account“/„Report this name“ im Profil.
2. Owner: Bundle-ID und Marke (vor WP5.1; `quantquiz.com` ist vergeben), Datenschutztext prüfen (WP6.3; jetzt auch Resend als Mail-Dienstleister nennen), Entscheidung, ob `quantquiz.vercel.app` zum Release auf die neue Domain weiterleitet. Erledigt: Migrationen, Redirect-URLs, Passwortlänge, Pause-Strategie, Domain, SMTP, Confirm email.

## Offene externe Blocker

Reset-Mail live testen (nach Release-Deploy) · Bundle-ID und Marke · Codemagic-Konto und App-Store-Connect-Integration · Google-Play-Konto (25 $) und geschlossener Test · Datenschutzerklärung für die App · echte Testgeräte.

## Hinweise für den nächsten Agenten

- Klassische Skripte in einem globalen Scope. Neue Module brauchen einen `<script>`-Tag in der richtigen Reihenfolge, einen Eintrag in `sw.js` (Precache und `CACHE`-Version, derzeit v17), in den ESLint-Globals (`tests/eslint.config.js`) und, wenn reine Logik, in `tests/tsconfig.json`. Neue Konstanten in `config.js` ebenso in die ESLint-Globals.
- `loadModule()` lädt `js/questions.js` automatisch vor dem jeweiligen Modul. Werte aus dem vm-Sandbox vor `deepEqual` per JSON kopieren (`plain()` in `questions.test.js`).
- Angemeldete Abläufe: `signedIn(app, { rpc, rest, auth })` vor `page.goto`; Gast mit erreichbarem Backend: `fakeSupabase(app, …)`; `failRpc(status)` für Fehler, `hangRpc()` für keine Antwort (mit Fake-Uhr 8,5 s laufen lassen); `app.log.rpc` enthält alle RPC-Aufrufe.
- SQL-Tests: `freshDb()` aus `tests/sql-helpers.js`; `d.as(uid|null, sql)` als API-Rolle, `d.admin(sql)` als Superuser, `d.signUp(name)`. Neue Migration = Datei in `supabase/migrations/` mit Zeitstempel-Präfix, wiederholt ausführbar (S-72 prüft das), und S-70 anpassen, wenn sie Rechte ändert.
- Beim Editieren per Python-Heredoc wertet Python `\n` und `\'` in JS-Strings selbst aus (echter Zeilenumbruch, Backslash fällt weg; zweimal passiert): Raw-Strings oder das Edit-Werkzeug nutzen. Browser-Hintergrund: `goBackground`/`comeBack` in `lifecycle.test.js`.
- In Playwright-Assertions keine `ElementHandle` an `assert.equal` geben: `node:assert` serialisiert sie und läuft aus dem Speicher. `locator(...).count()` benutzen.
- graphify indexiert weder CSS noch SQL. Nach Codeänderungen `graphify update .`.
