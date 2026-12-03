# QuantQuiz – QA-Checkliste

Jeder Punkt hat einen Beleg: automatischer Test (Datei/Name) oder manuelle Prüfung mit Datum, Gerät und Ergebnis. Was nicht geprüft werden konnte, heißt **NOT RUN** mit Grund. Spalten „Auto“ und „Manuell“ werden pro Sprint fortgeschrieben.

## A. Automatisch (`cd tests && npm run check`)

| Bereich | Prüfung | Datei |
|---|---|---|
| Statik | ESLint ganzes Repo, tsc-Check der Logik/Datenmodule | `eslint.config.js`, `tsconfig.json` |
| Engine | Punkte, Streak, Level, Sprint-Ende | `game.test.js` |
| Engine | Invarianten, Parität, Parser (Sprint 1) | geplant |
| Bot-Duell | Ablauf-Events, Pause/Resume, Aufgeben | `bot-duel.test.js` |
| Flows | V-01 Sprint als Gast, V-02a–g Teilen, V-03a–f Bot-Duell, V-06 Origins, AK-05.4 CDN aus | `e2e.test.js` |
| Layout | kein horizontales Scrollen bei 320×568, 360×640, 390×844, 768×1024; Screenshots | `layout.test.js` |
| Design | Tokens nur in `:root`, Kontraste AA, Schriften, Manifest-Farben | `tokens.test.js`, `contrast.test.js` |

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

- [ ] Registrierung (Benutzername-Regeln, vergebener Name, Bestätigungs-Mail kommt an)
- [ ] Login/Logout; Session bleibt nach App-Neustart
- [ ] Passwort-Reset per Mail-Link öffnet die App bzw. Web-Seite und setzt das Passwort
- [ ] Gewertete Runde: Score gespeichert, XP steigt, Rang-Aufstieg, Leaderboard-Eintrag
- [ ] Daily: ein Versuch pro UTC-Tag; Gast und Konto sehen dieselben Aufgaben
- [ ] Streak über Tagesgrenze (UTC) korrekt
- [ ] Kontolöschung: Bestätigung, danach Login unmöglich, Leaderboard-Einträge weg

## D. Geräte-Matrix (Sprint 6)

| Gerät | OS | Größe | Status |
|---|---|---|---|
| iPhone des Owners | iOS aktuell | – | ⏳ |
| iPhone SE (Simulator, falls verfügbar) | iOS min. Version | 4,7" | ⏳ |
| Android-Emulator Pixel | Android 14/15 | 6,1" | ⏳ |
| Android-Emulator klein | Android min. API | 5" | ⏳ |
| Desktop Chrome/Firefox/Safari | aktuell | – | ⏳ |

## E. Barrierefreiheit und Darstellung

- [ ] VoiceOver/TalkBack: Aufgabe, Feedback und Uhr werden angesagt; Dialoge fangen den Fokus
- [ ] Dynamische Schriftgröße / Zoom 200 % ohne abgeschnittene Inhalte
- [ ] Reduced Motion: keine Animationen, kein Konfetti
- [ ] Safe Areas (Notch, Home-Indicator), Hoch- und Querformat (die App ist auf Hochformat gesperrt)
