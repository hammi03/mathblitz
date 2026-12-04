# Übergabe – QuantQuiz (Claude Code ⇄ Codex ⇄ andere Agenten)

**Zuletzt aktualisiert:** 2026-12-04 · **Sprints 0–3 abgeschlossen, Sprint 4 und Sprint 4.1 (Design „Totem“) technisch fertig**: 🛑 wartet auf die visuelle Owner-Abnahme E8. Sprint 5 bleibt gesperrt. Branch `release/1.0`.

Verbindlich: `AGENTS.md`, `MASTER_PROMPT.md`, `docs/PRODUCT_SPEC.md`, `ROADMAP.md`, `docs/DECISIONS.md`. Befunde: `docs/audits/SPRINT_0_INVENTORY.md` (B-01–B-53 mit Status). Design: `docs/DESIGN_SYSTEM.md`, genehmigter Prototyp `docs/design/totem/`. Testabdeckung pro Modus: `docs/QA_CHECKLIST.md` A.1, Sicherheit und Backend nach Testebene: A.2.

## Aktueller Stand

| Sprint | Commits | Inhalt |
|---|---|---|
| 0 ✅ | `d9c229c`, `d201cdc`, `efa8f9a` | Notizen gesichert, Tooling (`npm run check`), Projektdokumente, `.vercelignore` |
| 1 ✅ | `1f200c6`, `423cdd0`, `8ef081d`, `5aab193` | Mathe-Engine `js/questions.js` mit Invarianten- und Paritätstests; gewertete Runden ohne Pause (B-02) |
| 2 ✅ | `38b6432`, `03125f6`, `4d67156`, `1ebf9f5`, `f943cce`, `a1a8b68`, `a0628bc`, `cf58c9e`, `dcde076` | Lifecycle-Matrix, robuster Speicher, Zen-Finish, Hintergrund-Pause, Community-Flag, Regelzeilen |
| 4 🛑 | `2d3e20d`, `2fc159c`, `290d362`, `1e1cd9b`, `385b95e`, `b0232a2`, `dc2f14b` (Doku), `801253d` (Review-Fixes) | Combo-Reiter, max. 3 Score-Pops, Reduced Motion V-04, Share-Karte auf Tokens, Icons/OG neu, `--shadow-pop` und Aliase, Numpad mit Clear und 44 px, Abnahme-Funde (Auflösung lesbar, Pop über der Uhr, Hover auf Touch, Duell-Zähler, Ladezustand, Abmelden) |
| 4.1 🛑 | `5014fbb` (Totem), `77ec9ac` (B-53), `c8ba3be`, `25b81a8` (Finish-Review), Spec-Review-Fix-Commit | Neue Richtung „Totem“ (Owner-Wahl aus drei Prototypen, D-037): Emaille, Schilder, Siebensegment-Fenster (DSEG7), Runde als Schildtafel, gezeichnete Marken, Share-Karte, Icons, OG-Bild |
| 3 ✅ | `7a98438`, `1f6e693`, `29b6dab`, `e468cb6`, `5b746d9`, `3b1f9e8`, `d8975c6`, `916b09a`, Review-Fix-Commit | PGlite-SQL-Tests; Gast-Daily = Server-Set (WP2.4); Kontolöschung; Namensfilter und Melden; UTC-Tagesziel; Auth-Fehler, Timeouts, Abmelden offline; Rechte-Inventar |

- **Produktion:** Web `a397a72` auf Vercel (unverändert). Supabase `luigbtlwavsdlzdbtbot` am 2026-12-03 kostenfrei reaktiviert, ACTIVE_HEALTHY. **Die drei Migrationen sind live** (D-025), Live-Sicherheitsproben T00–T33 grün und zurückgerollt. Keep-alive-Workflow auf `main` (`acb4a22`, D-026), einziger Push bisher; kein Vercel-Build dafür. Eigene Domain: Produktion zusätzlich unter **https://www.getquantquiz.com** (D-029); Auth-Mails über Resend von `noreply@getquantquiz.com`, live getestet (D-030).
- **Budget:** 0 € ausgegeben. Kein Push, kein Deploy.

## Teststand (2026-12-04, Sprint-4.1-Abschluss)

`cd tests && npm run check`, tatsächlich ausgeführt: `lint` 0 · `typecheck` 0 · `test` **239/239** bestanden, 0 übersprungen (Sprint 4: 212).
- Neu in 4.1: B-53 (Ergebnis nach Runde aus gescrolltem Menü, 360/320), rote Zerstörungsaktionen, kein Score-Pop neben einem Fehler bzw. beim Tippen, sichtbares Bot-Schild (U-05), 44-px-Ziele für Verlauf und Leaderboard-Namen, Schriftbudget gesamt ≤ 120 kB, Reduced Motion über die neuen Fenster. Jeder gefundene Fehler hatte zuerst einen roten Test (Gegenprobe ausgeführt).
- Teständerungen mit Begründung im Test und in D-037/D-041: Token-, Kontrast-, Icon-, Share-Karten-Tests an Totem angepasst; „passt auf eine Zeile“ zählt Text-Zeilenboxen; Kontrastpaar des gelöschten `--led-go` entfernt. Nichts gelockert.
- Unabhängige Prüfungen: Impeccable-Detektor (0 Befunde in `css/style.css`; der archivierte Prototyp ist ausgenommen), Finish-Reviewer zwei Runden (8 Punkte, dann Teilpunkte und eine Regression; alles umgesetzt oder in D-042 begründet zurückgestellt), `spec-reviewer` „pass with findings“ (M1/M2, L1–L9; umgesetzt bis auf L8 = veraltete `#options-toggle`-Klicks in Test-Helfern, harmlos).
- Nicht geprüft (NOT RUN): Forced-Colors-Modus der gezeichneten Marken, Screenreader auf iOS < 17.4 (`content: attr() / ""`), echte Geräte.
- Abnahme-Set: `cd tests && node acceptance-shots.js` (390×844, 360×640) sowie `VP=320x568` und `VP=1440x900` → 22 Screens je Größe in `tests/screenshots/acceptance/` (gitignored).

### Sprint 3 (zur Historie)

- `lint` 0 Befunde · `typecheck` 0 Fehler · `test` **177/177** bestanden, 0 fehlgeschlagen, 0 übersprungen (Sprint 2: 123)
- Nach Ebene getrennt (`docs/QA_CHECKLIST.md` A.2): **SQL lokal** (PGlite, `sql.test.js` S-01–S-72, `usernames.test.js` U-04) · **Mock** (Browser gegen Fake-Supabase: `account.test.js` A-xx, `lifecycle.test.js` L-30–L-44) · **Live**: nur lesend (Advisors ohne ERROR, Grants/Policies/Funktionen abgeglichen, Namenskonflikte 0, betroffene Bestandsnamen 0 von 5).
- Gegenproben: Alle neuen Browser- und SQL-Tests zu B-03, B-04, B-10, B-22, B-32–B-34 waren auf dem Code davor rot (A-03 ist ein Schutztest und war vorher schon grün).
- Unabhängige Prüfung: `spec-reviewer` über `dcde076..916b09a`, kein Muss-Befund; 5 Soll-Befunde behoben (B-37–B-40, S-72 prüft jetzt den ganzen Zustand), S-52 präzisiert. Offen als Hinweise: Gast-Daily nutzt das Datum des Geräts statt `shared.date`; kein Ladehinweis während der Gast-Daily-Anfrage; Abmelde-Knopf ohne Ladezustand (in Sprint 4 behoben: B-47, B-48; das Gerätedatum der Gast-Daily bleibt offen).
- **Live (2026-12-03, nach Owner-Freigabe):** Rechte-Inventar wie S-70/S-71, Advisors ohne ERROR, Proben T00–T33 (`supabase/live-probes.sql`) alle wie erwartet, danach Zählstände unverändert.
- **NOT RUN:** Abläufe über Supabase-Auth/PostgREST mit echten Konten (Registrierung, Mails, Löschen in der App; braucht SMTP) · Auth-Konfiguration (per MCP nicht lesbar; Redirects und Passwortlänge laut Owner gesetzt, D-027) · Geräteprüfung (ab Sprint 5).

## Nächste Schritte

1. 🛑 Owner: visuelle Abnahme E8 von „Totem“ anhand des Abnahme-Sets. Die Owner-Fragen aus D-042 sind entschieden (D-044: Play unten, kein XP-Fenster, Streak im Daily-Fenster); offen ist nur die Abnahme selbst. Änderungswünsche → als WP4.1.5 umsetzen, Screenshots neu erzeugen. Danach Sprint 5 (Capacitor) nach Freigabe; dort `docs/` aus dem App-Webordner lassen (der Prototyp lädt Google Fonts).
2. Owner: Bundle-ID und Marke (vor WP5.1; `quantquiz.com` ist vergeben), Datenschutztext prüfen (WP6.3; jetzt auch Resend als Mail-Dienstleister nennen), Entscheidung, ob `quantquiz.vercel.app` zum Release auf die neue Domain weiterleitet. Erledigt: Migrationen, Redirect-URLs, Passwortlänge, Pause-Strategie, Domain, SMTP, Confirm email.

## Offene externe Blocker

Reset-Mail live testen (nach Release-Deploy) · Bundle-ID und Marke · Codemagic-Konto und App-Store-Connect-Integration · Google-Play-Konto (25 $) und geschlossener Test · Datenschutzerklärung für die App · echte Testgeräte.

## Hinweise für den nächsten Agenten

- Klassische Skripte in einem globalen Scope. Neue Module brauchen einen `<script>`-Tag in der richtigen Reihenfolge, einen Eintrag in `sw.js` (Precache und `CACHE`-Version, derzeit v19), in den ESLint-Globals (`tests/eslint.config.js`) und, wenn reine Logik, in `tests/tsconfig.json`. Neue Konstanten in `config.js` ebenso in die ESLint-Globals.
- `loadModule()` lädt `js/questions.js` automatisch vor dem jeweiligen Modul. Werte aus dem vm-Sandbox vor `deepEqual` per JSON kopieren (`plain()` in `questions.test.js`).
- Angemeldete Abläufe: `signedIn(app, { rpc, rest, auth })` vor `page.goto`; Gast mit erreichbarem Backend: `fakeSupabase(app, …)`; `failRpc(status)` für Fehler, `hangRpc()` für keine Antwort (mit Fake-Uhr 8,5 s laufen lassen); `app.log.rpc` enthält alle RPC-Aufrufe.
- SQL-Tests: `freshDb()` aus `tests/sql-helpers.js`; `d.as(uid|null, sql)` als API-Rolle, `d.admin(sql)` als Superuser, `d.signUp(name)`. Neue Migration = Datei in `supabase/migrations/` mit Zeitstempel-Präfix, wiederholt ausführbar (S-72 prüft das), und S-70 anpassen, wenn sie Rechte ändert.
- Beim Editieren per Python-Heredoc wertet Python `\n` und `\'` in JS-Strings selbst aus (echter Zeilenumbruch, Backslash fällt weg; zweimal passiert): Raw-Strings oder das Edit-Werkzeug nutzen. Browser-Hintergrund: `goBackground`/`comeBack` in `lifecycle.test.js`.
- In Playwright-Assertions keine `ElementHandle` an `assert.equal` geben: `node:assert` serialisiert sie und läuft aus dem Speicher. `locator(...).count()` benutzen.
- Im JS steht an manchen Stellen ein echtes NBSP (U+00A0), z. B. im Duell-Code von `main.js`: in Python-Ersetzungen die Escape-Folge `\u00a0` ins Muster schreiben. Doppelte Backslashes in Regex-Strings (`\\s`) werden im Heredoc halbiert: das Edit-Werkzeug nutzen.
- Reduced Motion setzt `animation: none`: Code, der auf `animationend` wartet, braucht einen Zeit-Fallback (Score-Pop, Reaktionen).
- graphify indexiert weder CSS noch SQL. Nach Codeänderungen `graphify update .`.
- Totem: Ziffern sind echter Text in DSEG7; unbeleuchtete Segmente kommen aus `data-ghost` (MutationObserver in `ui.js`). ✓/✗/↗ bleiben als Glyphe im Text und werden per `.mark` (CSS-Maske) gezeichnet: Texte mit Marke per `innerHTML` mit `UI.mark()`/`withMarks()` setzen, nicht per `textContent`. Playwrights Fake-Uhr steuert keine CSS-Animationen: Screenshots nach Übergängen kurz in Echtzeit warten.
