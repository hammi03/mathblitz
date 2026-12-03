# QuantQuiz – Architektur

Stand 2026-12-03 (Sprint 0). Wird mit jedem Sprint fortgeschrieben. Geplante, noch nicht gebaute Teile sind mit **(geplant)** markiert.

## 1. Überblick

```
Browser / Capacitor-WebView (geplant)
 ├─ index.html + css/style.css (Arcade Night, Tokens in :root)
 ├─ js/*.js (klassische Skripte, ein globaler Scope, Reihenfolge = index.html)
 │    config → analytics → db → sound → game → daily → bot-duel → duel-client → ui → share-card → main
 ├─ sw.js (Precache/Offline, nur Web)
 └─ localStorage (Gast-Daten, Verlauf, Bestwerte, Einstellungen)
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
| `js/game.js` | reine Spiellogik: Fragen, Punkte, Streak, Level, Uhr per Zeitstempel (pausierbar) | nein |
| `js/daily.js` | UTC-Datum, Gast-Daily-Set (seeded mulberry32), Gast-Daily-Fortschritt | localStorage |
| `js/bot-duel.js` | Bot-Duell im Browser (Ablauf-Events wie der Server), pausierbar | Timer |
| `js/duel-client.js` | Socket.io-Client für Online-Duelle (inaktiv) | – |
| `js/ui.js` | Rendering, Screens, Dialoge, Toasts, Feedback-Effekte, `escapeHtml` | DOM |
| `js/share-card.js` | Canvas-Bild 1080×1350 für das Teilen | Canvas |
| `js/main.js` | App-Controller: Menü, Auth, Spielablauf, Ergebnis, Leaderboard, Duell, Teilen, Verlauf | DOM |

Die Aufgabengeneratoren stehen derzeit in `js/game.js`, `js/daily.js`, `js/bot-duel.js`, `server/duel.js` und `_gen_questions` (SQL). Sprint 1 bündelt den Client-Teil in einem gemeinsamen Modul und sichert Server und SQL per Paritätstest ab.

## 3. Datenfluss einer gewerteten Runde

1. `main.startGame` → nach dem Countdown `DB.startGame` bzw. `DB.startDaily`. Der Server erzeugt die Aufgaben, speichert sie in `game_sessions` und startet damit die Server-Uhr.
2. Der Client spielt die gelieferten Aufgaben (`Game.start({predefinedQuestions})`) und sammelt alle Antworten.
3. `DB.submitGame(sessionId, answers)`: Der Server rechnet Punkte, Streak und Zeit aus den gespeicherten Aufgaben neu, prüft Plausibilität (Mindestzeit pro richtige Antwort, Zeitfenster) und schreibt `scores` bzw. `daily_scores` sowie XP und Tages-Streak in `profiles`.
4. Ist die Session fehlgeschlagen oder fehlt das Netz, spielt der Client lokal weiter. Das Ergebnis heißt dann „not saved“.

## 4. Wettbewerbsintegrität (Ist-Stand)

- Score, XP, Streak und Zeit gewerteter Runden kommen **nur** vom Server. Der Client sendet nur Antworten.
- Direkte Tabellen-Schreibrechte sind entzogen. Interne Tabellen sind nur per RPC erreichbar.
- Grenzen: Die Aufgaben stehen im Client. Ein Skript kann richtig antworten, gebremst nur durch `min_sec` (1,0/1,5/2,5 s pro richtiger Antwort) und die Zeitfenster. Ein Rate-Limit gibt es nur über die Supabase-Standards. Das ist für 1.0 akzeptiert und wird nicht weiter ausgebaut.
- Bekannter Defekt-Verdacht B-02: Pausen in gewerteten Sessions verfälschen die Server-Zeit oder führen zur Ablehnung. Lösung in Sprint 1: keine Pause in gewerteten Sessions.

## 5. Persistenz (Gerät)

`localStorage`-Schlüssel: `quantquiz_guest_daily` (Gast-Daily), `quantquiz_history` (letzte 20 Runden), `quantquiz_sound`, `quantquiz_prefs` (Menü-Einstellungen), `quantquiz_progress` (Tagesziel und Spiel-Streak), `quantquiz_best_<mode>_<diff>[_<time>s]` (Bestwerte). Supabase-Session über supabase-js (localStorage). In der App (geplant) prüfen wir, ob WKWebView-localStorage ausreicht oder Capacitor Preferences nötig ist (iOS kann WebView-Speicher bei Speicherdruck räumen).

## 6. Online-Duelle (deaktiviert)

`server/server.js` + `server/duel.js`: Express und Socket.io, Matchmaking-Warteschlange, Bot nach 8 s, Challenge-Codes (10 min), serverseitige Wertung, Prüfung des Supabase-Tokens, Mindestabstand zwischen Antworten. Zustand nur im Speicher, eine Instanz, keine Wiederverbindung. Für 1.0 aus (E11). Der Wiedereinstieg ist ein eigener Meilenstein (Härtung, Hosting-Kosten, Datenschutz).

## 7. Mobile (geplant, Sprint 5, E5)

- `mobile/` mit eigener `package.json` (Capacitor). Ein Kopierskript kopiert die statischen Web-Dateien nach `mobile/www`. Die Web-Root bleibt ohne Build.
- `js/platform.js` als Adapter: Web-Fallback (navigator.vibrate/share) oder Capacitor-Plugins (Haptics, Share, Filesystem, App, StatusBar, Preferences).
- In der App: `supabase-js` lokal gebündelt (`js/vendor/`), kein socket.io, kein Service Worker, kein Vercel Analytics.
- Deep Link für den Passwort-Reset. iOS-Build über einen Codemagic-Workflow nach dem Muster PrayerApp, Android lokal.

## 8. Tests und Qualität

`tests/` (eigene `package.json`):
- `node:test`: Logik-Unit-Tests über `vm` (`game`, `bot-duel`), Tokens, Kontrast
- Playwright (Chromium, Gast, `*.supabase.co` blockiert): Sprint, Teilen, Bot-Duell, Netzwerk-Origins, Layout bei 4 Viewports
- `npm run lint`: ESLint über das ganze Repo
- `npm run typecheck`: tsc --checkJs über die Logik- und Datenmodule (config, game, daily, bot-duel, db, sound, analytics). `main.js` und `ui.js` (DOM-lastig) prüft vorerst nur ESLint. Der Plattform-Adapter kommt mit Sprint 5 in den Typecheck.

## 9. Auslieferung

- Web: Vercel-Projekt `mathblitz` deployt `main` (Produktion zuletzt `a397a72`). `.vercelignore` hält Repo-Interna (Docs, Tests, Server, SQL, Mobile) aus dem Deploy.
- Kein Deploy oder Push durch Agenten ohne Owner-Freigabe.
