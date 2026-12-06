# QuantQuiz – QA-Checkliste

Jeder Punkt hat einen Beleg: automatischer Test (Datei/Name) oder manuelle Prüfung mit Datum, Gerät und Ergebnis. Was nicht geprüft werden konnte, heißt **NOT RUN** mit Grund. Spalten „Auto“ und „Manuell“ werden pro Sprint fortgeschrieben.

## A. Automatisch (`cd tests && npm run check`)

| Bereich | Prüfung | Datei |
|---|---|---|
| Statik | ESLint ganzes Repo, tsc-Check der Logik/Datenmodule | `eslint.config.js`, `tsconfig.json` |
| Engine | Punkte, Streak, Level, Sprint-Ende | `game.test.js` |
| Engine | Invarianten, Parität, Parser; Rundenzeit-Ende, `finish()` | `questions.test.js`, `game.test.js` |
| Gewertet | Keine Pause, Zeit inkl. Dialog, B-23-Ablauf | `ranked.test.js` |
| Lifecycle | Matrix A.1 (Gast und angemeldet gegen eine Fake-Supabase im Test) | `lifecycle.test.js`, `e2e.test.js` |
| Bot-Duell | Ablauf-Events, Pause/Resume, Aufgeben | `bot-duel.test.js` |
| Flows | V-01 Sprint als Gast, V-02a–g Teilen, V-03a–f Bot-Duell, V-06 Origins, AK-05.4 CDN aus | `e2e.test.js` |
| Layout | kein horizontales Scrollen bei 320×568, 360×640, 390×844, 768×1024; Screenshots | `layout.test.js` |
| Design | Tokens nur in `:root`, alle benutzten Tokens definiert, keine Aliase, Hover nur bei `(hover: hover)`, Kontraste AA, Schriften, Manifest-Farben | `tokens.test.js`, `contrast.test.js` |
| Feedback | Combo-Anzeige, max. 3 Score-Pops, Pop über keinem HUD-Text/Aufgabe/Reiter und im Bild (3 Größen), Sound aus = kein Ton (AK-02.5), Fehlerzeile einzeilig bei 320 px, keine Layout-Sprünge, Konfetti-Farben, V-04 Reduced Motion, Auflösung bleibt lesbar, Duell-Zähler, ohne `navigator.vibrate` | `feedback.test.js` |
| Share-Karte | alle Modi 1080×1350, Farben aus Tokens, kein Text über dem Rand, keine Überlappung | `share-card.test.js` |
| Icons | Namen/Größen, Palette, Maskable-Sicherheitszone, OG-Bild | `icons.test.js` |
| Numpad | Tasten, ≥ 44 px und sichtbar bei 4 Handygrößen, Tippen/Löschen/Clear, Fokus, keine OS-Tastatur, Duell, Maus ohne Pad | `numpad.test.js` |
| SQL (lokal) | RPCs, RLS, Grants, Migrationen in PGlite (S-xx, Matrix A.2) | `sql.test.js` |
| Namen | Format, Filter, Parität Client ↔ SQL | `usernames.test.js` |
| Konto | Löschen, Anmelde-/Registrierungsfehler, Abmelden ohne Server, Melden | `account.test.js` |

### A.1 Lifecycle-Matrix (Sprint 2)

Test-IDs: `L-xx` in `lifecycle.test.js`, `V-xx`/`B-02` in `e2e.test.js`. „–“ = nicht eigens getestet.

| Modus | Start → Ende → Ergebnis | Verlassen + weiter | Give up | Play again | Hintergrund | Gewertet (angemeldet) |
|---|---|---|---|---|---|---|
| Classic | L-01 (Zeit exakt) | L-01, B-02 | L-02 (kein Ergebnis, kein später Timer) | L-01 (frischer Zustand, eine Uhr) | L-14, L-17 | B-02 (Dialog, Uhr, Submit), L-11 (Give up: kein Submit), L-15 (Hintergrund: 1 Submit), L-12 (Start scheitert → Training) |
| Sprint | L-03, V-01 | – | – | L-03 | L-25 | L-08 (Dialog zählt, 1 Submit mit 10 Antworten), L-13 (Ablehnung bleibt sichtbar), L-26 (Hintergrund: Zeit läuft) |
| Zen | L-04, L-05 (Finish) | L-04 | L-04 (ohne Ergebnis) | L-04 | L-25 | nie gewertet |
| Daily | L-06, AK-04.10 | L-07 (Warnung) | L-07 (Versuch verbraucht) | gesperrt (L-06) | L-25 | L-09 (Dialog, Give up ohne Submit), L-10 (20 Antworten, 1 Submit), L-26 (Hintergrund: Zeit läuft) |
| Community (Web) | L-20 | – | – | gesperrt (L-20) | – | nie gewertet; App ohne Modus: L-21 |
| Bot-Duell | V-03a/b | V-03c | V-03c | V-03e | L-16 | nie gewertet |

Speicher voll/kaputt (B-26): L-18, L-19. Regelzeilen: L-22–L-24. Gast-Daily (E6): L-30 (Server-Set), L-31/L-32 (Practice daily offline bzw. ohne Antwort). UTC-Tag: L-40. Ohne Antwort vom Server: L-41 (Start), L-42 (Submit), L-43 (Daily-Start), L-44 (Leaderboard), L-45 (Community), A-04 (Kontolöschung).

### A.2 Sicherheit und Backend (Sprint 3)

Drei Ebenen, nicht austauschbar: **SQL lokal** = PGlite mit den echten SQL-Dateien (beweist die Datenbanklogik, nicht die Live-Instanz). **Mock** = Browser gegen die Fake-Supabase im Test (beweist das App-Verhalten bei gegebenen Server-Antworten). **Live** = echte Supabase-Datenbank, Proben T00–T33 aus `supabase/live-probes.sql` (2026-12-03, mit Rollback; direkt in der Datenbank, also ohne Supabase-Auth, PostgREST und Mails).

| Prüfung | SQL lokal | Mock (Browser) | Live |
|---|---|---|---|
| Zugriff ohne Anmeldung (anon-Rechte) | S-01, S-05, S-70 | – | T10–T14; Rechte-Inventar wie S-70; Advisors ohne ERROR |
| Zugriff auf fremde Konten | S-03, S-50 (Löschen trifft nur den Aufrufer), S-51 | A-03 (kein Löschen im fremden Profil) | T21, T27, T33 |
| Score/XP/Streak direkt schreiben | S-02 | – | T12, T20, T22 |
| Manipulation Score, Zeit, Antworten | S-10 (Neuberechnung), S-13 (Zeitprüfung), S-14, S-16 | B-02, L-08, L-13 | T23 (ehrlich: ok), T25 (zu schnell), T26 (zu spät) |
| Dieselbe Session mehrfach einreichen | S-11, S-12 | L-15 (1 Submit) | T24 |
| Mehr als ein gewerteter Daily-Versuch | S-20, S-21 | L-09, L-10 | T29 |
| UTC-Tagesgrenze | S-22, S-23 | L-40 | T15 (Datum = UTC-Tag); Tageswechsel live NOT RUN |
| Unvollständige / abgebrochene Session | S-14, S-15 | L-11, L-12, L-41 | T26 (abgelaufen) |
| Kontolöschung vollständig | S-50, S-52 (PGlite: Funktionseigentümer ist Superuser, Supabase-Rechte nur lesend live geprüft) | A-01, A-02, A-04 | T30–T33 (nur Datenbank; Löschen über die echte App NOT RUN) |
| Gast-Daily = Konto-Daily | S-40, S-41 | L-30 | T15, T28 |
| Namensfilter | S-60, S-61, U-04 | A-10 | T01, T16; Bestand: 0 von 5 Namen betroffen |
| Sicherheitsinventar, wiederholbare Migrationen | S-70–S-72 | – | Inventar nach dem Einspielen identisch mit S-70/S-71 |

## B. Manuell pro Modus (Web, Android, iOS)

Für Classic (30/60/90), Sprint, Zen, Daily, Bot-Duell jeweils:
- [ ] Start aus dem Menü, Countdown 3-2-1, erste Aufgabe lesbar
- [ ] Eingabe per Numpad und (Web) Tastatur; Enter wertet genau einmal
- [ ] Richtig/Falsch: Symbol, Text, Ton, Haptik; Lösung bei Falsch lesbar
- [ ] Uhr/Fortschritt korrekt; Ende zum richtigen Zeitpunkt
- [ ] Ergebnis: Score, Richtig/Falsch, Zeit, Verdict; Bestwert-Logik
- [ ] Play again / Menu; Teilen (Bild + Text) gehört zur letzten Runde
- [ ] Abbruch über Dialog und Zurück-Taste (Android-Hardware-Taste, iOS-Wischgeste)
- [ ] App in den Hintergrund und zurück: Training pausiert, gewertete Runde läuft weiter (Hinweis sichtbar)
- [ ] Flugmodus: Gast-Modi spielbar; Konto-Funktionen zeigen einen klaren Hinweis

## C. Konto und Fortschritt (benötigt erreichbares Backend)

- [ ] Registrierung (Benutzername-Regeln, gesperrter und vergebener Name, Passwort ≥ 8, Bestätigungs-Mail kommt an)
- [ ] Login/Logout; Session bleibt nach App-Neustart
- [ ] Passwort-Reset per Mail-Link öffnet die App bzw. Web-Seite und setzt das Passwort
- [ ] Gewertete Runde: Score gespeichert, XP steigt, Rang-Aufstieg, Leaderboard-Eintrag
- [ ] Daily: ein Versuch pro UTC-Tag; Gast und Konto sehen dieselben Aufgaben
- [ ] Streak über Tagesgrenze (UTC) korrekt
- [ ] Kontolöschung: Bestätigung, danach Login unmöglich, Leaderboard-Einträge weg
- [ ] „Report this name“ öffnet eine Mail mit dem Namen
- [ ] Flugmodus während Anmeldung, gewertetem Start, Submit und Abmelden: Klartext, nichts hängt

## D. Geräte-Matrix (Sprint 6)

| Gerät | OS | Größe | Status |
|---|---|---|---|
| iPhone des Owners | iOS aktuell | – | ⏳ |
| iPhone SE (Simulator, falls verfügbar) | iOS min. Version | 4,7" | ⏳ |
| Android-Emulator „Medium Phone“ | Android 16 (API 36) | 1080×2400 | 🟡 2026-12-06 Rauchtest Sprint 5 (Start, Menü, Runde, Haptik-Aufrufe, Zurück, Teilen, Reset-Link, Flugmodus) ✅; volle Matrix in Sprint 6 |
| Android-Emulator klein | Android min. API | 5" | ⏳ |
| Desktop Chrome/Firefox/Safari | aktuell | – | ⏳ |

## E. Barrierefreiheit und Darstellung

- [ ] VoiceOver/TalkBack: Aufgabe, Feedback und Uhr werden angesagt; Dialoge fangen den Fokus
- [ ] Dynamische Schriftgröße / Zoom 200 % ohne abgeschnittene Inhalte
- [ ] Reduced Motion: keine Animationen, kein Konfetti (im Browser automatisch geprüft: V-04; auf Geräten offen)
- [ ] Safe Areas (Notch, Home-Indicator), Hoch- und Querformat (die App ist auf Hochformat gesperrt)
