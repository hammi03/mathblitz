# QuantQuiz – Entscheidungen

Format: ID · Datum · Entscheidung · Begründung · Quelle. „Owner“ = Entscheidung des Inhabers, „Annahme“ = vom Agenten getroffen und hier zur Prüfung festgehalten.

## Owner-Entscheidungen (2026-12-03, Freigabe Sprint-0-Plan)

| ID | Entscheidung |
|---|---|
| E1 | Arbeitsbasis `release/1.0`, abgezweigt von `feat/arcade-design @ 76f1bea`. Geprüft: Die 7 Commits von PR #4 (`origin/feat/password-reset`) sind identisch enthalten (`git cherry` leer); nichts wird doppelt integriert. |
| E2 | SQL- und Serveränderungen sind erlaubt, soweit für Korrektheit, Sicherheit, Auth, Datenintegrität oder Release-Reife nötig. Nur als versionierte Migration mit Regressionstest, keine ungeprüften Änderungen an der Live-DB. Damit ist die Regel der Arcade-Spec („SQL/Server nicht ändern“) für dieses Release aufgehoben. |
| E3 | Budget 0 €. Kostenlose Lint-, Typecheck- und Test-Abhängigkeiten sind erlaubt. Keine kostenpflichtigen Dienste ohne ausdrückliche Freigabe. |
| E4 | Community-Modus in der App ausblenden, bis Aufgabenpool und sicherer Freigabeprozess existieren. Code bleibt, keine Admin-Plattform. |
| E5 | Capacitor ist die Mobile-Architektur. Android-Builds lokal unter Windows, iOS über einen Cloud-Build-Workflow (Muster: `PrayerApp/codemagic.yaml`), keine kostenpflichtigen Build-Dienste. iOS-Abnahme auf dem iPhone des Owners. |
| E6 | Gäste und Kontoinhaber bekommen dieselbe Daily. Gewertete Ergebnisse validiert der Server. Offline gestartete Gast-Sessions haben ein deterministisches Set oder sind eindeutig als nicht vergleichbare Übung getrennt. Keine irreführenden Vergleiche. |
| E7 | Supabase Free-Tier bleibt. Kein automatischer Wechsel zu Pro. Vor dem Release Verfügbarkeit, Auth, SMTP, Kosten und Alternativen prüfen. Ein zuverlässiges Backend ist Voraussetzung für angebotene Online-Funktionen. |
| E8 | Arcade Night fertigstellen, kein Rewrite. Explizite visuelle Abnahme mit Screenshots vor dem Abschluss von Sprint 4. Ein Redesign nur mit gesonderter Freigabe. |
| E9 | Produktname QuantQuiz. Bundle-ID und Markenprüfung vor der Festlegung mit dem Owner abstimmen. |
| E10 | 1.0 kostenlos, ohne Werbung, Abo oder IAP, ohne Monetarisierungs-SDKs. |
| E11 | Online-Multiplayer bleibt in 1.0 aus, der Server-Code bleibt (nachgelagerter Meilenstein). Math-RPG nicht in 1.0. Keine neuen Modi oder Rechenarten ohne Freigabe. |
| E12 | Wettbewerbsintegrität: gewertete und Trainings-Sessions getrennt. Pausen dürfen die Server-Zeit nicht manipulieren. Server-Zeit ist maßgeblich. Das Pausieren in gewerteten Sessions darf transparent eingeschränkt werden. |
| E13 | Lint und statische Prüfung mindestens für Spiellogik, Plattform-Adapter und Sicherheitsmodule. Keine TypeScript-Migration aus ästhetischen Gründen. |

## Technische Entscheidungen und Annahmen

| ID | Datum | Entscheidung | Begründung |
|---|---|---|---|
| D-001 | 2026-12-03 | `graphify-out/`, `.claude/worktrees/` und `/screenshots/` sind git-ignoriert. Die 62 Screenshots (5,3 MB) bleiben lokal liegen. | Generierte bzw. lokale Artefakte. Screenshots im Repo würden über Vercel öffentlich ausgeliefert und das Repo dauerhaft aufblähen. Die Test-Screenshots entstehen reproduzierbar in `tests/screenshots/`. |
| D-002 | 2026-12-03 | `spec-reviewer.md` liegt in `.claude/agents/`, `KICKOFF.md` in `docs/archive/KICKOFF-arcade.md`, `SPEC.md` in `docs/specs/ARCADE_DESIGN_SPEC.md`. | Agent-Definitionen lädt Claude Code nur aus `.claude/agents/`. Die Arcade-Spec ist jetzt Teil der Produkt-Spec und keine eigene Release-Spec mehr. |
| D-003 | 2026-12-03 | `AGENTS.md` ist die einzige Regelquelle, `CLAUDE.md` importiert sie (`@AGENTS.md`) und ergänzt nur Claude-Spezifisches und die graphify-Regeln (unverändert). | Gleiche Regeln für Claude Code, Codex und andere Agenten, keine Duplikate. |
| D-004 | 2026-12-03 | ESLint-Konfiguration in `tests/eslint.config.js`, `npm run lint` läuft aus dem Repo-Root über `js/`, `sw.js`, `server/` und `tests/`. | Die Root-`package.json` bleibt verboten (Vercel). ESLint 9 prüft nur Dateien unterhalb der Basis, darum läuft es vom Root aus. Eine Gegenprobe mit fehlerhaftem Code hat bestätigt, dass die Regeln greifen. |
| D-005 | 2026-12-03 | `tsc --checkJs` (TypeScript 7, `strict: false`) über `config`, `game`, `daily`, `bot-duel`, `db`, `sound`, `analytics`; dazu kommen der Plattform-Adapter (Sprint 5) und das Fragenmodul (Sprint 1). `main.js` und `ui.js` prüft vorerst nur ESLint. | Erfüllt E13 ohne TS-Migration. Ein voller DOM-Typecheck von `main.js`/`ui.js` brächte über 100 reine Typisierungs-Meldungen (`HTMLElement.value` usw.) ohne Fehlerwert. |
| D-006 | 2026-12-03 | `npm test` = `node --test --test-concurrency=1` (Standard-Dateierkennung). | `node --test .` bricht auf Node 22 mit „Could not find '.'“ ab (B-07). |
| D-007 | 2026-12-03 | `.vercelignore` schließt Repo-Interna vom Web-Deploy aus. | Docs, Tests, Server-Code, SQL und künftig `mobile/` sollen nicht öffentlich unter quantquiz.vercel.app liegen. Die Wirkung zeigt sich erst beim nächsten Deploy durch den Owner (NOT RUN). |
| D-008 | 2026-12-03 | Die Schwierigkeitsbereiche (easy 11–49, medium 51–99, hard 101–3000) bleiben. Nur die falschen Kommentare werden korrigiert. | Eine Änderung der Bereiche wäre eine Produktänderung (E11) und würde bestehende Bestwerte und Leaderboards entwerten. Die große Streuung von „hard“ steht als Hinweis in der Spec. |
| D-009 | 2026-12-03 | Der Antwort-Parser nimmt ein führendes Minus an; negative Zahlen werden als falsch gewertet. | Das Numpad hat eine Minus-Taste. Ob sie bleibt, ist eine Designfrage (B-27, WP4.5, Owner-Abnahme). Bis dahin soll ein getipptes Minus nicht ins Leere laufen. |
| D-010 | 2026-12-03 | Gewertete Runden sind nicht pausierbar (Regel in `Game`, nicht nur im UI). Der Dialog sagt das. Läuft die Uhr bei offenem Dialog ab, schließt er sich und das Ergebnis erscheint. | Umsetzung von E12 ohne SQL-Änderung. Die Server-Zeit ist maßgeblich; eine Pause würde nur die Anzeige verfälschen oder zur Ablehnung führen (B-02). |
| D-011 | 2026-12-03 | Angemeldete Abläufe werden im Browser gegen eine Fake-Supabase im Test geprüft (`signedIn()`); externe Integrationstests gegen eine echte Instanz bleiben NOT RUN, bis der Owner eine Test-Instanz bzw. die reaktivierte DB freigibt. | Keine Produktionszugriffe (AGENTS.md). Die Fake-Antworten folgen den RPC-Verträgen aus `supabase-security.sql`. |
| D-012 | 2026-12-03 | Server- und SQL-Generator bleiben eigene Kopien, abgesichert durch Paritätstests (statt geteiltem Code). | `server/` ist CommonJS-Node, SQL ist plpgsql; ein gemeinsamer Code wäre nur mit Build-Schritt möglich (verboten für die Web-Root). |
| D-013 | 2026-12-03 | `COMMUNITY_MODE` in `js/config.js` erkennt die App an `window.Capacitor.isNativePlatform()`. In der App fehlen der Modus und „Submit a problem“, eine gespeicherte Community-Wahl wird zu Classic. | Kein Build-Schritt für Web und App nötig (E4). Capacitor setzt das Objekt vor den App-Skripten. |
| D-014 | 2026-12-03 | App/Tab im Hintergrund: Trainingsrunden und Bot-Duell öffnen ihren Verlassen-Dialog (Uhr steht), gewertete Runden laufen ohne Dialog weiter. | E12. Wer zurückkommt, sieht „Keep playing“ statt einer weitergelaufenen Uhr. Die nativen App-Events (Capacitor `appStateChange`) hängen sich in WP5.3 an dieselbe Funktion. |
| D-015 | 2026-12-03 | B-23: `submit_game` lehnt Runden mit mehr Antworten als Aufgaben weiter ab, der Client begrenzt nicht. Die Meldung sagt jetzt, was passiert ist. | Über 150 Antworten in höchstens 90 s sind nur durch Spammen erreichbar. Die Ablehnung ist dann richtig. |
| D-016 | 2026-12-03 | Die Regelzeile steht auf dem 3-2-1-Bildschirm (vor jeder Runde, auch bei der Daily, die direkt startet), beim Bot-Duell auf „Opponent found“. Die Beschreibungen im Menü bleiben. | Einziger Ort, den jede Runde vor dem Start zeigt. Die Gestaltung ist Teil der Design-Abnahme in WP4.6. |
