# Übergabe – QuantQuiz (Claude Code ⇄ Codex ⇄ andere Agenten)

**Zuletzt aktualisiert:** 2026-12-06 · **Sprints 0–5 abgeschlossen** (Sprint 5 lokal: Android-APK läuft auf dem Emulator; iOS-Build und echte Geräte NOT RUN). Sprint 6 wartet auf die Owner-Freigabe. Branch `release/1.0`, auf GitHub gepusht (Owner-Freigabe 2026-12-06); `main` unverändert.

Verbindlich: `AGENTS.md`, `MASTER_PROMPT.md`, `docs/PRODUCT_SPEC.md`, `ROADMAP.md`, `docs/DECISIONS.md`. Befunde: `docs/audits/SPRINT_0_INVENTORY.md` (B-01–B-53 mit Status). Design: `docs/DESIGN_SYSTEM.md`, genehmigter Prototyp `docs/design/totem/`. Testabdeckung pro Modus: `docs/QA_CHECKLIST.md` A.1, Sicherheit und Backend nach Testebene: A.2.

## Aktueller Stand

| Sprint | Commits | Inhalt |
|---|---|---|
| 0 ✅ | `d9c229c`, `d201cdc`, `efa8f9a` | Notizen gesichert, Tooling (`npm run check`), Projektdokumente, `.vercelignore` |
| 1 ✅ | `1f200c6`, `423cdd0`, `8ef081d`, `5aab193` | Mathe-Engine `js/questions.js` mit Invarianten- und Paritätstests; gewertete Runden ohne Pause (B-02) |
| 2 ✅ | `38b6432`, `03125f6`, `4d67156`, `1ebf9f5`, `f943cce`, `a1a8b68`, `a0628bc`, `cf58c9e`, `dcde076` | Lifecycle-Matrix, robuster Speicher, Zen-Finish, Hintergrund-Pause, Community-Flag, Regelzeilen |
| 4 ✅ (abgelöst durch 4.1) | `2d3e20d`, `2fc159c`, `290d362`, `1e1cd9b`, `385b95e`, `b0232a2`, `dc2f14b` (Doku), `801253d` (Review-Fixes) | Combo-Reiter, max. 3 Score-Pops, Reduced Motion V-04, Share-Karte auf Tokens, Icons/OG neu, `--shadow-pop` und Aliase, Numpad mit Clear und 44 px, Abnahme-Funde (Auflösung lesbar, Pop über der Uhr, Hover auf Touch, Duell-Zähler, Ladezustand, Abmelden) |
| 4.1 ✅ | `5014fbb` (Totem), `77ec9ac` (B-53), `c8ba3be`, `25b81a8` (Finish-Review), `dfb8cdb` (Spec-Review), `5b251cf` (Play unten), E8 erteilt | Neue Richtung „Totem“ (Owner-Wahl aus drei Prototypen, D-037): Emaille, Schilder, Siebensegment-Fenster (DSEG7), Runde als Schildtafel, gezeichnete Marken, Share-Karte, Icons, OG-Bild |
| 5 ✅ | `62879a6` (Web-Seite WP5.2–5.4), `163acd9` (native Projekte WP5.1, 5.5–5.7), `d00aa1a` (gradlew ausführbar), `f4c64f2` (Review-Fixes), `af63af4` (Doku) | Capacitor 8 in `mobile/` (`de.aziz.quantquiz`), `js/platform.js` (Haptik, Teilen, Preferences-Sicherung, Hintergrund, Android-Zurück, Statusleiste, randlos), supabase-js lokal, kein SW/Analytics/socket.io in der App, Reset-Link `de.aziz.quantquiz://auth`, Icons/Startbildschirm, `codemagic.yaml` |
| 3 ✅ | `7a98438`, `1f6e693`, `29b6dab`, `e468cb6`, `5b746d9`, `3b1f9e8`, `d8975c6`, `916b09a`, Review-Fix-Commit | PGlite-SQL-Tests; Gast-Daily = Server-Set (WP2.4); Kontolöschung; Namensfilter und Melden; UTC-Tagesziel; Auth-Fehler, Timeouts, Abmelden offline; Rechte-Inventar |

- **Produktion:** Web `a397a72` auf Vercel (unverändert). Supabase `luigbtlwavsdlzdbtbot` am 2026-12-03 kostenfrei reaktiviert, ACTIVE_HEALTHY. **Die drei Migrationen sind live** (D-025), Live-Sicherheitsproben T00–T33 grün und zurückgerollt. Keep-alive-Workflow auf `main` (`acb4a22`, D-026), einziger Push bisher; kein Vercel-Build dafür. Eigene Domain: Produktion zusätzlich unter **https://www.getquantquiz.com** (D-029); Auth-Mails über Resend von `noreply@getquantquiz.com`, live getestet (D-030).
- **Budget:** 0 € ausgegeben. Kein Push, kein Deploy.

## Teststand (2026-12-06, Sprint-5-Abschluss)

`cd tests && npm run check`, tatsächlich ausgeführt: `lint` 0 · `typecheck` 0 · `test` **269/269** bestanden, 0 übersprungen (Sprint 4.1: 239; +1 nach D-055). Service Worker `quantquiz-v20`.
- Neu: `tests/app.test.js` (29 Tests) mit einer Fake-Capacitor-Brücke im Browser: Haptik statt Vibration, Teilen über Cache-Datei, Abbruch kopiert nichts, Hintergrund pausiert einmal, Android-Zurück für Dialog/Runde/Ergebnis/Menü, Sicherung und Wiederherstellung ohne Überschreiben, Statusleiste, randlose Insets, Reset-Link (Schema, Start-URL, abgelaufener und fremder Link), nur eigene Herkunft in App und Web.
- **Emulator** (Android 16, API 36, `npm run android:debug`, Gast, keine Produktionsschreibzugriffe): App startet ohne JS-Fehler, alle 7 Plugins registriert; Haptik-Aufrufe im Log; Zurück öffnet den Verlassen-Dialog, ein zweites Zurück schließt ihn und die Runde läuft weiter, Zurück im Menü minimiert; `de.aziz.quantquiz://auth#error=…` öffnet die App und zeigt „This link has expired…“; System-Teilen zeigt Bild und Text, Schließen ergibt `cancelled`; im Flugmodus startet die App mit Schriften und Runde. Startbildschirm-Farbe dabei korrigiert (D-053).
- **Unabhängige Prüfung:** `spec-reviewer` über `7751b4b..d00aa1a`: „fail“ mit M1 (Android-Zurück beim Laden einer gewerteten Runde zeigte das Menü über der laufenden Runde), S1–S4, C1–C9. Alle Muss- und Soll-Befunde und C1–C5, C7–C9 umgesetzt, jeder Fehler zuerst mit rotem Test (D-054). Offen: C6 (Datentypen im Privacy-Manifest, WP6.4). Nach den Fixes APK neu gebaut (BUILD SUCCESSFUL); Emulator-Rauchtest vor den Fixes.
- **NOT RUN:** iOS-Build (Windows; der Codemagic-Workflow „checks“ baut ohne Signatur), echte Geräte, echte Reset-Mail mit Sitzung (Redirect-URL seit 2026-12-06 eingetragen, Ablauf noch nicht live getestet), Markenrecherche. Codemagic: erster Lauf „Checks and unsigned builds“ (Owner, 2026-12-06): Prüfungen grün, iOS brach bei der Paketauflösung ab (kein `capacitor-swift-pm` 8.3.8), behoben mit D-055; neuer Lauf steht aus.

### Sprint 4.1 (zur Historie, 2026-12-04)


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

1. 🛑 Owner: Freigabe für Sprint 6 (QA, Security-Review, Datenschutz für die App, Store-Texte, Audit-Übergabe).
2. Owner (siehe `docs/RELEASE_CHECKLIST.md`): Push von `release/1.0` erteilt und ausgeführt (2026-12-06, Branch auf GitHub; `main` und Produktion unverändert); in Codemagic Repo verbinden, Keystore `quantquiz_keystore` hochladen; Datenschutztext (jsDelivr streichen, Resend nennen; WP6.3); Markenrecherche; Entscheidung, ob `quantquiz.vercel.app` zum Release auf die neue Domain weiterleitet.
3. Lokal bauen: `cd mobile && npm ci && npm run android:debug` (JDK aus Android Studio, `JAVA_HOME` setzen). Nach Änderungen am Web: `npm run sync`. Icons neu: `node tests/make-icons.js mobile`, dann `npm run assets` in `mobile/`.

## Offene externe Blocker

Reset-Mail live testen (nach Release-Deploy, Web und App) · Marke · iOS-Build (Codemagic) · Codemagic-Konto und App-Store-Connect-Integration · Google-Play-Konto (25 $) und geschlossener Test · Datenschutzerklärung für die App · echte Testgeräte.

## Hinweise für den nächsten Agenten

- Klassische Skripte in einem globalen Scope. Neue Module brauchen einen `<script>`-Tag in der richtigen Reihenfolge, einen Eintrag in `sw.js` (Precache und `CACHE`-Version, derzeit v20), in den ESLint-Globals (`tests/eslint.config.js`) und, wenn reine Logik, in `tests/tsconfig.json`. Neue Konstanten in `config.js` ebenso in die ESLint-Globals.
- `loadModule()` lädt `js/questions.js` automatisch vor dem jeweiligen Modul. Werte aus dem vm-Sandbox vor `deepEqual` per JSON kopieren (`plain()` in `questions.test.js`).
- Angemeldete Abläufe: `signedIn(app, { rpc, rest, auth })` vor `page.goto`; Gast mit erreichbarem Backend: `fakeSupabase(app, …)`; `failRpc(status)` für Fehler, `hangRpc()` für keine Antwort (mit Fake-Uhr 8,5 s laufen lassen); `app.log.rpc` enthält alle RPC-Aufrufe.
- SQL-Tests: `freshDb()` aus `tests/sql-helpers.js`; `d.as(uid|null, sql)` als API-Rolle, `d.admin(sql)` als Superuser, `d.signUp(name)`. Neue Migration = Datei in `supabase/migrations/` mit Zeitstempel-Präfix, wiederholt ausführbar (S-72 prüft das), und S-70 anpassen, wenn sie Rechte ändert.
- Beim Editieren per Python-Heredoc wertet Python `\n` und `\'` in JS-Strings selbst aus (echter Zeilenumbruch, Backslash fällt weg; zweimal passiert): Raw-Strings oder das Edit-Werkzeug nutzen. Browser-Hintergrund: `goBackground`/`comeBack` in `lifecycle.test.js`.
- In Playwright-Assertions keine `ElementHandle` an `assert.equal` geben: `node:assert` serialisiert sie und läuft aus dem Speicher. `locator(...).count()` benutzen.
- Im JS steht an manchen Stellen ein echtes NBSP (U+00A0), z. B. im Duell-Code von `main.js`: in Python-Ersetzungen die Escape-Folge `\u00a0` ins Muster schreiben. Doppelte Backslashes in Regex-Strings (`\\s`) werden im Heredoc halbiert: das Edit-Werkzeug nutzen.
- Reduced Motion setzt `animation: none`: Code, der auf `animationend` wartet, braucht einen Zeit-Fallback (Score-Pop, Reaktionen).
- graphify indexiert weder CSS noch SQL. Nach Codeänderungen `graphify update .`.
- Totem: Ziffern sind echter Text in DSEG7; unbeleuchtete Segmente kommen aus `data-ghost` (MutationObserver in `ui.js`). ✓/✗/↗ bleiben als Glyphe im Text und werden per `.mark` (CSS-Maske) gezeichnet: Texte mit Marke per `innerHTML` mit `UI.mark()`/`withMarks()` setzen, nicht per `textContent`. Playwrights Fake-Uhr steuert keine CSS-Animationen: Screenshots nach Übergängen kurz in Echtzeit warten.
- App: Alles Native läuft über `js/platform.js` (Brücke `Capacitor.nativePromise`/`addListener`, keine Plugin-Pakete im Web). `NATIVE_APP` (config.js) unterscheidet App und Web. Im Browser-Test simuliert `fakeBridge` in `tests/app.test.js` die Brücke. `mobile/www/` und `android/app/src/main/assets/public` sind erzeugt und gitignored; `copy-web.js` bestimmt, was in die App kommt (kein `docs/`, kein OG-Bild).
- Windows: `gradlew.bat` nur mit vollem Pfad aufrufen (`build-android.js`); `@capacitor/assets` bricht manchmal mit EBUSY ab, dann erneut starten. XML-Kommentare dürfen kein `--` enthalten.
