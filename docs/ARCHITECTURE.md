# QuantQuiz – Architektur

Stand 2026-12-06 (Sprint 5). Wird mit jedem Sprint fortgeschrieben. Geplante, noch nicht gebaute Teile sind mit **(geplant)** markiert.

## 1. Überblick

```
Browser / Capacitor-WebView (iOS, Android: mobile/)
 ├─ index.html + css/style.css („Totem“, Tokens in :root)
 ├─ js/vendor/supabase-js-2.120.0.js (eigene Herkunft, kein CDN)
 ├─ js/*.js (klassische Skripte, ein globaler Scope, Reihenfolge = index.html)
 │    config → platform → analytics → db → sound → questions → game → daily → usernames → bot-duel
 │    → duel-client → ui → share-card → main
 ├─ sw.js (Precache/Offline, nur Web)
 ├─ localStorage (Gast-Daten, Verlauf, Bestwerte, Einstellungen)
 └─ App: native Plugins über die Capacitor-Brücke (Haptics, Share, Filesystem, App, StatusBar,
    Preferences, SplashScreen), nur über js/platform.js
        │ HTTPS (supabase-js, RPCs)
        ▼
Supabase (Projekt luigbtlwavsdlzdbtbot, eu-west-1, Free-Tier)
 ├─ Auth (E-Mail/Passwort, Reset-Link)
 ├─ Postgres mit RLS: profiles, scores, daily_scores, game_sessions, daily_challenges, community_questions
 └─ RPCs (security definer): start_game, start_daily, submit_game, get_leaderboard,
    submit_community_question, username_available
server/ (Node + Socket.io, Online-Duelle) – deaktiviert (DUELS_ONLINE=false), Railway offline
```

## 2. Module

| Datei | Rolle | DOM/Timer |
|---|---|---|
| `js/config.js` | Supabase-URL und Anon-Key (öffentlich), Feature-Flags `DUELS_ONLINE`, `PUSH_REMINDERS` | – |
| `js/analytics.js` | `track()` → Vercel Web Analytics (nur Web), UTM-Anreicherung | – |
| `js/db.js` | einzige Supabase-Schnittstelle: Auth, Sessions, Leaderboards, Daily, Community | – |
| `js/sound.js` | Web-Audio-Synth-Sounds, Mute-Schalter, `Sound.vibrate` (Haptik-Einstieg) | Audio |
| `js/questions.js` | Mathe-Engine: Schwierigkeitsbereiche, Generator, Daily-Mix, Seed-RNG, Punkte, Antwort-Parser | nein |
| `js/game.js` | reine Spiellogik: Rundenablauf, Streak, Level, Uhr per Zeitstempel (pausierbar, außer bei gewerteten Runden) | nein |
| `js/daily.js` | UTC-Datum, Gast-Daily-Set (seeded mulberry32), Gast-Daily-Fortschritt | localStorage |
| `js/bot-duel.js` | Bot-Duell im Browser (Ablauf-Events wie der Server), pausierbar | Timer |
| `js/duel-client.js` | Socket.io-Client für Online-Duelle (inaktiv) | – |
| `js/ui.js` | Rendering, Screens, Dialoge, Toasts, Feedback-Effekte, `escapeHtml` | DOM |
| `js/share-card.js` | Canvas-Bild 1080×1350 für das Teilen | Canvas |
| `js/main.js` | App-Controller: Menü, Auth, Spielablauf, Ergebnis, Leaderboard, Duell, Teilen, Verlauf | DOM |

Die Aufgaben erzeugt im Client nur noch `js/questions.js`. Zwei Kopien laufen außerhalb des Browsers und bleiben bewusst eigenständig: `server/duel.js` (Node) und `_gen_questions` (SQL). `tests/questions.test.js` prüft, dass Bereiche, Daily-Mix und Punkte überall gleich sind.

## 3. Datenfluss einer gewerteten Runde

1. `main.startGame` → nach dem Countdown `DB.startGame` bzw. `DB.startDaily`. Der Server erzeugt die Aufgaben, speichert sie in `game_sessions` und startet damit die Server-Uhr.
2. Der Client spielt die gelieferten Aufgaben (`Game.start({predefinedQuestions})`) und sammelt alle Antworten.
3. `DB.submitGame(sessionId, answers)`: Der Server rechnet Punkte, Streak und Zeit aus den gespeicherten Aufgaben neu, prüft Plausibilität (Mindestzeit pro richtige Antwort, Zeitfenster) und schreibt `scores` bzw. `daily_scores` sowie XP und Tages-Streak in `profiles`.
4. Ist die Session fehlgeschlagen oder fehlt das Netz, spielt der Client lokal weiter. Das Ergebnis heißt dann „not saved“.
5. Jede Anfrage, auf die der Spieler wartet, gibt nach 8 s auf (`withTimeout` in `js/db.js`, D-022): Start → Trainingsrunde, Daily-Start → Menü, Submit → „the score may not have been saved“, Abmelden → Sitzung lokal beendet.
6. Gast-Daily: `DB.getDailyQuestions()` (RPC `get_daily_questions`, dasselbe Set wie `start_daily`, nichts wird gespeichert). Ohne Antwort: lokales Übungs-Set (`Questions.practiceDailySet`), Ergebnis heißt „Practice daily“ (D-018).

## 4. Wettbewerbsintegrität (Stand Sprint 3)

Rechte (geprüft in `tests/sql.test.js` S-70/S-71, nach den Migrationen):
- `anon` darf aufrufen: `get_daily_questions`, `get_leaderboard`, `username_available`. Lesen: Profile, Scores, Daily-Scores, freigegebene Community-Aufgaben (RLS-Policies nur SELECT).
- `authenticated` zusätzlich: `start_game`, `start_daily`, `submit_game`, `submit_community_question`, `delete_account`.
- `game_sessions` und `daily_challenges` sind für beide Rollen nicht lesbar. Alle Security-Definer-Funktionen setzen `search_path`. Tabellen-Schreibrechte sind Supabase-Standard-Grants, RLS ohne Schreib-Policy sperrt sie (S-02).
- Migrationen: `supabase/migrations/` (Dateiname = Reihenfolge), wiederholt ausführbar (S-72), lokal getestet, **live erst nach Owner-Freigabe**.

Bekannte, akzeptierte Grenzen für 1.0:
- Aufgaben stehen im Client (B-12), das Daily-Set ist vor dem gewerteten Versuch sichtbar (B-35, Folge von E6). Gebremst durch `min_sec` pro richtiger Antwort, Zeitfenster und einen Versuch pro UTC-Tag.
- Ein Daily-Start ohne Antwort kann den Versuch verbraucht haben (B-36).
- Kein eigenes Rate-Limit über die Supabase-Standards hinaus.

Weitere Punkte:

- Score, XP, Streak und Zeit gewerteter Runden kommen **nur** vom Server. Der Client sendet nur Antworten.
- Direkte Tabellen-Schreibrechte sind entzogen. Interne Tabellen sind nur per RPC erreichbar.
- Grenzen: Die Aufgaben stehen im Client. Ein Skript kann richtig antworten, gebremst nur durch `min_sec` (1,0/1,5/2,5 s pro richtiger Antwort) und die Zeitfenster. Ein Rate-Limit gibt es nur über die Supabase-Standards. Das ist für 1.0 akzeptiert und wird nicht weiter ausgebaut.
- Lebenszyklus einer Runde: `Game.start` → Antworten → Ende genau einmal (letzte Antwort, Uhr bei 0, `finish()` bei Zen oder `stop()` beim Aufgeben). Ab dem Ende steht die Rundenzeit (`endedAt`). `finishGame` läuft nur nach einem echten Ende und schickt höchstens einmal `submit_game` (die Session wird vorher geleert).
- Hintergrund: `visibilitychange` → `pauseForBackground()` in `main.js` (Training: Verlassen-Dialog, gewertet: nichts). WP5.3 hängt das native `appStateChange` daran.
- Gerätespeicher: `readStored`/`writeStored` in `main.js` fangen vollen, gesperrten oder kaputten Speicher ab (B-26).
- `COMMUNITY_MODE` (`js/config.js`): in der App aus, im Web an (E4, D-013).
- Gewertete Runden (`Game.start({ranked: true})`, d. h. mit Server-Session) lassen sich nicht pausieren. Der Verlassen-Dialog sagt „Ranked round: the clock keeps running.“ und schließt sich, wenn die Runde abläuft. Trainingsrunden pausieren weiterhin (B-02, E12).
- Gegenüber dem Server zählen nur Antworten. Was der Client misst (Zeit, Punkte), ist Anzeige; maßgeblich sind die Werte aus `submit_game`.

## 5. Persistenz (Gerät)

`localStorage`-Schlüssel: `quantquiz_guest_daily` (Gast-Daily), `quantquiz_history` (letzte 20 Runden), `quantquiz_sound`, `quantquiz_prefs` (Menü-Einstellungen), `quantquiz_progress` (Tagesziel und Spiel-Streak), `quantquiz_best_<mode>_<diff>[_<time>s]` (Bestwerte). Supabase-Session über supabase-js (localStorage). In der App zusätzlich eine Sicherung aller `quantquiz_*`-Werte in nativen Preferences (`quantquiz_backup`), geschrieben nach jeder Runde und beim Wechsel in den Hintergrund, beim Start vor `App.init` zurückgespielt, ohne vorhandene Werte zu überschreiben (D-049). Die Sitzung wird nicht gesichert.

## 6. Online-Duelle (deaktiviert)

`server/server.js` + `server/duel.js`: Express und Socket.io, Matchmaking-Warteschlange, Bot nach 8 s, Challenge-Codes (10 min), serverseitige Wertung, Prüfung des Supabase-Tokens, Mindestabstand zwischen Antworten. Zustand nur im Speicher, eine Instanz, keine Wiederverbindung. Für 1.0 aus (E11). Der Wiedereinstieg ist ein eigener Meilenstein (Härtung, Hosting-Kosten, Datenschutz).

## 7. Mobile (Sprint 5, E5)

- `mobile/`: eigene `package.json` mit Capacitor 8.3.7 (D-047, D-055), `capacitor.config.json` (`de.aziz.quantquiz`, „QuantQuiz“), `copy-web.js` kopiert die Web-Dateien nach `mobile/www/` (gitignored), `android/` und `ios/` (Swift Package Manager) sind eingecheckt. `npm run sync` = kopieren + `cap sync`; `npm run assets` erzeugt Icons und Startbild aus `mobile/assets/` (Vorlagen aus `tests/make-icons.js mobile`).
- `js/config.js` → `NATIVE_APP` (Capacitor-Brücke vorhanden). In der App: kein Service Worker, kein Vercel Analytics, kein Community-Modus (E4), keine Online-Duelle.
- `js/platform.js`: Haptik, Teilen (Datei über Filesystem in den Cache, dann Share), Hintergrund, Android-Zurück, App-Links, Datensicherung, Statusleiste. Im Web fällt alles auf die Browser-APIs zurück. Tests: `tests/app.test.js` mit nachgebauter Brücke.
- Passwort-Reset: `de.aziz.quantquiz://auth` (D-050), `DB.openAuthLink`.
- Nur iPhone, nur Hochformat (D-051). Android randlos; Abstände über `--safe-*` (D-049).
- Builds: Android-Debug lokal (`cd mobile && npm run android:debug`, JDK aus Android Studio). iOS und signierte Builds über `codemagic.yaml` (D-052).

## 8. Tests und Qualität

`tests/` (eigene `package.json`):
- `node:test`: Logik-Unit-Tests über `vm` (`game`, `bot-duel`), Tokens, Kontrast
- Playwright (Chromium, Gast, `*.supabase.co` blockiert): Sprint, Teilen, Bot-Duell, Netzwerk-Origins, Layout bei 4 Viewports
- Angemeldete Abläufe: `signedIn()` in `tests/helpers.js` beantwortet alle Supabase-Anfragen im Test selbst (Fake-Session, RPC-Antworten pro Test). Nichts verlässt den Rechner. Das ersetzt keine Integrationstests gegen eine echte Supabase-Instanz; die stehen in `docs/RELEASE_CHECKLIST.md` (Stufe 3).
- SQL (`sql.test.js`, `usernames.test.js` U-04): PGlite, Postgres im Testprozess mit Supabase-Ersatz (D-017). Prüft Funktionen, RLS und Grants der Live-SQL plus Migrationen, nicht die Live-Instanz.
- Konto (`account.test.js`): Löschen, Anmelde- und Registrierungsfehler, Abmelden ohne Server, Namen und Melden, gegen die Fake-Supabase.
- `npm run lint`: ESLint über das ganze Repo
- `npm run typecheck`: tsc --checkJs über die Logik- und Datenmodule (config, questions, game, daily, bot-duel, db, sound, analytics). `main.js` und `ui.js` (DOM-lastig) prüft vorerst nur ESLint. Der Plattform-Adapter kommt mit Sprint 5 in den Typecheck.

## 9. Auslieferung

- Web: Vercel-Projekt `mathblitz` deployt `main` (Produktion zuletzt `a397a72`). `.vercelignore` hält Repo-Interna (Docs, Tests, Server, SQL, Mobile) aus dem Deploy.
- Kein Deploy oder Push durch Agenten ohne Owner-Freigabe.
