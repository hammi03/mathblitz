# Sprint 0 – Bestandsaufnahme und Befundmatrix

Stand 2026-12-03 · Basis `feat/arcade-design @ 76f1bea` · geprüft per Codeanalyse, Testlauf (72/72 grün), Supabase-MCP (nur lesend), Vercel-MCP (nur lesend).

## Ist-Stand Infrastruktur

| Punkt | Befund | Beleg |
|---|---|---|
| Git | `main` = `origin/main` = `a397a72` (PR #3). PR #4 `feat/password-reset` (7 Commits) ist ungemergt, aber vollständig in `feat/arcade-design` enthalten (`git cherry` leer). Arcade-Arbeit: 5 Commits darauf. Das lokale `main` war veraltet (`43c02bd`), harmlos. | `git log`, `git cherry` |
| Produktion Web | Vercel-Projekt `mathblitz`, Produktions-Deploy `a397a72` (READY). | Vercel `list_deployments` |
| Supabase | Projekt `luigbtlwavsdlzdbtbot` (eu-west-1) ist **INACTIVE** (Free-Tier-Pause). Live funktionieren Konten, XP und Leaderboard derzeit nicht. Advisors und Schema sind ohne Reaktivierung nicht prüfbar (NOT RUN). | Supabase `list_projects` |
| Duell-Server | Railway-Testzeitraum abgelaufen, `DUELS_ONLINE=false`. | `js/config.js`, Projektnotizen |
| Tests | 72/72 grün (über `node --test`); `npm test` war auf Node 22 kaputt. | Testlauf |
| Lint/Typecheck | gab es nicht. | – |
| Math-RPG | kein Code in diesem Repo, `C:\Users\hammi\mathnerds` (Flutter/Nakama-Gerüst, nur Starter) oder `C:\Users\hammi\headmath_app` (Flask-MVP). | Suche |

## Funktionsmatrix

Legende: ✅ funktioniert und ist getestet · 🟢 funktioniert (Code gelesen), Test fehlt · 🟡 teilweise · 🔴 Code da, nicht in Betrieb · ⚪ nur Idee

| Bereich | Status | Anmerkung |
|---|---|---|
| Classic 30/60/90 s | ✅ | Gast lokal, Konto mit Server-Session (150 Fragen) |
| Sprint 10 Fragen | ✅ | Leaderboard zählt nur 10/10 |
| Zen | 🟢 | Ende nur über den Verlassen-Dialog |
| Daily | 🟡 | Gast-Set ≠ Konto-Set |
| Community | 🟡 | Freigabe nur von Hand in der DB, Pool unbekannt |
| Bot-Duell | ✅ | lokal, Tests V-03a–f |
| Online-Duell | 🔴 | Server offline |
| Konten | 🟡 | Reset vorhanden; SMTP/Redirect offen; keine Löschung |
| XP/Ränge | 🟢 | serverseitig |
| Streaks | 🟡 | drei Arten, UTC und lokales Datum gemischt |
| Bestwerte/Verlauf | 🟢 | lokal |
| Leaderboards | 🟢 | live aus (DB pausiert) |
| Teilen | ✅ | Karte noch in alter Palette |
| Sound/Haptik | 🟢 | iOS ohne Haptik (`navigator.vibrate` fehlt) |
| Offline/PWA | 🟢 | `sw.js` v15 |
| Achievements, Push, RPG | ⚪ | – |

## Befundmatrix

Schwere: Critical / High / Medium / Low. Status: offen · ✔ erledigt (Commit) · extern (Owner).

| ID | Befund | Schwere | Arbeitspaket | Status |
|---|---|---|---|---|
| B-01 | Aufgabengenerator 5-fach dupliziert (`game.js`, `daily.js`, `bot-duel.js`, `server/duel.js`, SQL), kein Paritätstest | Medium | WP1.1, WP1.2 | ✔ `1f200c6` |
| B-02 | **Verdacht:** Pause (Verlassen-Dialog) in gewerteter Classic-Runde > ~7 s → Server lehnt ab (`elapsed > time_limit + 10`). In Sprint/Daily fließt die Pausenzeit in die Server-Zeit. **Bestätigt** (Browser-Test war auf dem alten Code rot). | High | WP1.5 | ✔ `423cdd0` |
| B-03 | Gast-Daily-Set ≠ Konto-Daily-Set; „Beat me“-Vergleich irreführend | Medium | WP2.4, WP3.1 | ✔ `1f6e693` (L-30–L-32, S-40, S-41; Migration live 2026-12-03, Live-Probe T15/T28) |
| B-04 | Streaks mischen UTC (Daily/Server) und lokales Datum (Tagesziel/Spiel-Streak) | Medium | WP3.4 | ✔ `5b746d9` (L-40, auf altem Code rot) |
| B-05 | Kommentare zur Schwierigkeit in `js/game.js` widersprechen den Werten | Low | WP1.1 | ✔ `1f200c6` |
| B-06 | Keine Pause bei Tab- oder App-Hintergrund (`visibilitychange` fehlt) | Medium | WP2.3, WP5.3 | ✔ Web `a1a8b68` (L-14–L-17); native App-Events folgen in WP5.3 |
| B-07 | `npm test` auf Node 22 kaputt | Medium | WP0.2 | ✔ `d201cdc` |
| B-08 | Kein Lint, kein Typecheck | Medium | WP0.2 | ✔ `d201cdc` |
| B-09 | Supabase-Projekt pausiert | Blocker | WP3.2 | reaktiviert 2026-12-03 (D-024); Keep-alive alle 3 Tage (D-026); Risiko bleibt, falls GitHub den Workflow abschaltet |
| B-10 | Keine Kontolöschung in der App (Store-Pflicht: Apple 5.1.1(v), Google Play) | High | WP3.3 | ✔ `29b6dab` (S-50–S-52, A-01–A-04; live seit 2026-12-03, Live-Probe T30–T33; Löschen über die echte App-Oberfläche NOT RUN) |
| B-11 | SMTP und Redirect-URLs für Auth-Mails nicht konfiguriert (Supabase-Standard-SMTP stellt nur an Team-Adressen zu) | Blocker | WP3.7 | ✔ 2026-12-03: eigene Domain, Resend-SMTP, Confirm email an, Bestätigungsmail live getestet (D-030); Reset-Mail live nach Release-Deploy |
| B-12 | Aufgaben liegen im Client; ein Skript kann bis zur Plausibilitätsgrenze punkten | Low | WP3.6 (dokumentieren) | akzeptiert, dokumentiert (`docs/ARCHITECTURE.md` §4) |
| B-13 | Zen hat kein sichtbares „Finish“ | Low | WP2.2 | ✔ `f943cce` (L-04, L-05) |
| B-14 | Community in der App ohne Pool und Freigabeprozess | Medium | WP2.5 (E4: ausblenden) | offen |
| B-15 | Arcade-Reste: Combo-Fortschritt, höchstens 3 Score-Pops, Test V-04, Share-Karte mit Hex-Werten, Icons/OG | Medium | WP4.1–4.3 | ✔ `2d3e20d`, `2fc159c`, `290d362` |
| B-16 | `--shadow-pop: var(--shadow-pop)` ist zirkulär, der Schatten an `css/style.css:1292` fehlt | Low | WP4.4 | ✔ `2d3e20d` (Token-Test, auf altem Code rot) |
| B-17 | Haptik auf iOS fehlt | Medium | WP5.3 | offen |
| B-18 | supabase-js und socket.io kommen per CDN: App nicht offline-fähig, jsDelivr steht im Datenschutz | Medium | WP5.2 | offen |
| B-19 | Service Worker in der Capacitor-WebView unnötig und unzuverlässig | Low | WP5.2 | offen |
| B-20 | Impressum und Datenschutz sind auf das Web ausgerichtet (Vercel Analytics, jsDelivr) | Medium | WP6.3 | offen |
| B-21 | Vercel liefert Repo-Interna mit aus (Docs, Tests, Server, SQL) | Low | WP0.4 | offen |
| B-22 | Benutzernamen sind nutzergenerierte Inhalte ohne Filter oder Meldeweg (Apple 1.2) | Medium | WP3.5 | ✔ `e468cb6` (U-01–U-04, S-60, S-61, A-10, A-11; live seit 2026-12-03, Live-Probe T01/T16) |
| B-23 | Gewertete Classic-Runde: mehr als 150 Antworten → lokale Ersatzfragen → `submit_game` lehnt ab (`too_many_answers`). **Korrigiert (Sprint 2):** Die frühere Begründung zählte nur richtige Antworten; die Grenze gilt aber für alle Antworten. Erreichbar nur mit über 150 Versuchen in höchstens 90 s, also durch Spammen. | Low | WP1.4, WP3.1 | ✔ geprüft `38b6432`: Ablehnung gewollt (D-015), Meldung präzisiert; SQL-Seite prüft der PGlite-Test in Sprint 3 |
| B-24 | Vercel Analytics funktioniert in der App nicht (`/_vercel/insights`) | Low | WP5.2 | offen |
| B-25 | `flashLevelUp` und `setSaveStatus` nutzen Alias-Tokens per Inline-Style | Low | WP4.4 | ✔ `2d3e20d` (Aliase entfernt, Test) |
| B-26 | `saveGameHistory` und Bestwerte nutzten `localStorage` ohne Fehlerbehandlung. Bei vollem oder gesperrtem Speicher oder kaputten Daten brach `finishGame` vor dem Ergebnis ab. | Medium | WP2.1 | ✔ `1ebf9f5` (L-18, L-19, auf altem Code rot) |
| B-27 | Das Numpad hat eine Minus-Taste, obwohl jedes Ergebnis positiv ist; ein Minus macht jede Antwort falsch | Low | WP4.5 (Design, Owner-Abnahme E8) | ✔ `1e1cd9b` (Clear statt Minus, D-031; Abnahme E8) |
| B-28 | Antwort-Parser: `parseInt` hätte `"12abc"` als 12 gewertet. **Nicht erreichbar**, weil `ui.js` die Eingabe schon filtert; Parser und Filter jetzt zentral in `js/questions.js` | – | WP1.3 | ✔ Härtung `1f200c6` |
| B-29 | Design-Hook (impeccable) meldet „cramped padding“ in `index.html` (Text zu nah am Rand eines umrandeten oder farbigen Containers). Element nicht benannt; die Meldung ist nicht durch Sprint 0/1 entstanden (dort nur ein Script-Tag ergänzt) | Low | WP4.6 (prüfen bei der visuellen Abnahme) | geprüft: in den 44 Abnahme-Screenshots kein Text zu nah an einem Rand gefunden; Owner sieht es in E8 |
| B-30 | Rundenzeit lief nach dem Ende weiter: Sprint und Daily zählten die 400 ms Feedback bis zum Ergebnis mit (10,40 s statt 10,00 s), Classic bis zu 100 ms. Betraf Anzeige, Bestwert und Historie (die Server-Zeit gewerteter Runden nicht). | Low | Sprint 2 | ✔ `03125f6` (auf altem Code rot) |
| B-31 | Nach einer Community-Runde stand „Play again“, führte aber nur ins Menü | Low | WP2.5 | ✔ `a0628bc` (L-20, auf altem Code rot) |
| B-32 | Anmeldung zeigte den rohen Server-Text („Invalid login credentials“, „Failed to fetch“) | Low | WP3.7 | ✔ `3b1f9e8` (A-20, A-21, auf altem Code rot) |
| B-33 | Keine Zeitgrenze für Backend-Anfragen: ohne Antwort hingen Anmeldung, gewerteter Start (leerer Spielbildschirm), Daily-Start, „Saving score…“ und Leaderboard „Loading…“ unbegrenzt | Medium | WP3.7 | ✔ `3b1f9e8` (A-22, L-41–L-44, auf altem Code rot) |
| B-34 | Abmelden ohne erreichbaren Server schlug still fehl, der Spieler blieb angemeldet | Medium | WP3.7 | ✔ `3b1f9e8` (A-24, A-25, auf altem Code rot) |
| B-35 | Folge von E6: Ein angemeldeter Spieler kann das Daily-Set vor seinem gewerteten Versuch über `get_daily_questions` sehen | Low | WP3.6 | akzeptiert (D-018) |
| B-36 | Daily-Start ohne Antwort (Timeout) kann den Versuch serverseitig verbraucht haben; der nächste Start meldet „already played“ | Low | WP3.7 | akzeptiert (D-022) |
| B-37 | Review Sprint 3: Community-Runde ohne Server-Antwort blieb als leerer Spielbildschirm ohne Ausweg stehen (Quit und Zurück wirkungslos) | Medium | WP3.7 | ✔ Review-Fix (L-45, auf altem Code rot) |
| B-38 | Review Sprint 3: Kontolöschung ohne Antwort meldete „Couldn't delete“, obwohl der Server gelöscht haben kann; die Sitzung blieb | Low | WP3.3 | ✔ Review-Fix (A-04, auf altem Code rot) |
| B-39 | Review Sprint 3: Datenschutzerklärung nannte den Supabase-Abruf der Gast-Daily nicht | Low | WP3.1 | ✔ Review-Fix (Text; Prüfung durch den Owner in WP6.3) |
| B-40 | Review Sprint 3: Namensfilter traf häufige Vornamen (Nazir, Nazira) und Wörter (Swanky, Atwater); der Test hatte die Fälle verdeckt | Low | WP3.5 | ✔ Review-Fix (Liste gekürzt, Fehltreffer offen getestet, U-02) |
| B-41 | Konfetti nutzte Tokens des alten Designs (`--ball`, `--amber`, `--rally`): 3 von 4 Farben transparent | Low | WP4.1 | ✔ `2d3e20d` (auf altem Code rot) |
| B-42 | Nach einer falschen Antwort war „Wrong, it's N“ nur 160 ms sichtbar (AK-02.2), Solo und Duell | Medium | WP4.6 | ✔ `385b95e` (D-032, auf altem Code rot) |
| B-43 | Score-Pop „+20 ×2“ lag neben der Punktzahl und verdeckte die Uhr | Low | WP4.6 | ✔ `385b95e` (auf altem Code rot) |
| B-44 | Bot-Duell: der eigene „✓“-Zähler zählte nie mit (nur der des Bots) | Low | WP4.6 | ✔ `385b95e` (auf altem Code rot) |
| B-45 | Hover-Zustand blieb auf Touch-Geräten nach einem Tipp hängen | Low | WP4.6 | ✔ `385b95e` (D-034) |
| B-46 | Numpad und Fußleiste auf Handys bis 600 px Höhe nur 40 px hoch (unter 44 px) | Low | WP4.5 | ✔ `1e1cd9b` (auf altem Code rot) |
| B-47 | Während eine Runde ihre Aufgaben vom Server lädt (bis 8 s), stand die Aufgabe der Vorrunde auf der Karte | Low | WP4.6 | ✔ `b0232a2` (L-46, auf altem Code rot) |
| B-48 | Abmelden ohne Ladezustand, doppelt drückbar (Hinweis aus dem Sprint-3-Review) | Low | WP4.6 | ✔ `b0232a2` (A-26) |
| B-49 | Review Sprint 4 (Muss): Die stehende Auflösung „✗ Wrong, it's N“ stand unter der nächsten Aufgabe und las sich wie deren Lösung | Medium | WP4.6 | ✔ `801253d` (nennt jetzt die Aufgabe: „✗ Wrong, it's 396 (18 × 22)“; auf altem Code rot) |
| B-50 | Review Sprint 4 (Soll): Score-Pop lag auf dem Label „Score“ und stieg auf kleinen Handys aus dem Bild | Low | WP4.6 | ✔ `801253d` (Pop an der linken Kartenkante; Test prüft jedes sichtbare Bild bei 3 Größen; auf altem Code rot) |
| B-51 | Review Sprint 4 (Hinweis): Tippen während „Loading problems…“ löschte den Hinweis; der Combo-Reiter der Vorrunde blieb beim Laden stehen | Low | WP4.6 | ✔ `801253d` (L-46, auf altem Code rot) |
| B-52 | Nachprüfung Review: Score-Pop verdeckte auf 320/360 px das linke Ende der Fortschrittsleiste (bis 5 px) | Low | WP4.6 | ✔ Folge-Commit (Pop mittig zwischen Leiste und Aufgabe, ohne Aufstieg; Test um die Leiste erweitert, auf altem Code rot) |
| B-53 | Finish-Review Sprint 4.1: Nach einer Runde, die aus einem gescrollten Menü gestartet wurde, öffnete das Ergebnis auf kurzen Handys nach unten gescrollt (Titelschild „New best!“ abgeschnitten). Ursache: das eigene `history.back()` auf dem Ergebnis ließ den Browser die Scroll-Position des Menüs wiederherstellen | Medium | WP4.1.4 | ✔ `history.scrollRestoration = 'manual'`; Test B-53 in `numpad.test.js` (360×640, 320×568), auf altem Code rot |

## Mobile-Architektur: Vergleich (Kurzfassung)

Capacitor: ~95 % Wiederverwendung, eine Codebasis, Store-Risiko „Apple 4.2“ durch native Funktionen und Offline-Betrieb abfedern. Expo/React Native: UI-Rewrite (~2.400 Zeilen JS und 1.300 Zeilen CSS). Bestehende mobile Architektur: keine. → **Capacitor** (Owner E5).
