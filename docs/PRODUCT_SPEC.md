# QuantQuiz – Produktspezifikation Version 1.0

Stand 2026-12-03 · verbindlich nach Owner-Freigabe vom 2026-12-03 (Entscheidungen E1–E11 in `docs/DECISIONS.md`).
Design: „Totem“ nach `docs/DESIGN_SYSTEM.md` (seit Sprint 4.1, D-037). Die funktionalen Kriterien aus `docs/specs/ARCADE_DESIGN_SPEC.md` gelten weiter als Teil der Spec: F-01 ohne die Startwerte und die Typografie aus Abschnitt 6 (AK-01.1–01.7: Tokens nur im `:root`, AA-Kontrast, IDs nur mit JS, kein Überlauf bei 320/360/390/768, selbst gehostete Schriften mit OFL, Manifest und `theme-color`, SW-Cache) sowie F-02–F-06 (Combo, Score-Pops, Reduced Motion, Share-Karte auf Tokens, Icons); Farben, Schriften und Radien ersetzt Totem.

## 1. Produkt

QuantQuiz ist eine schnelle Kopfrechen-Challenge: Multiplikation unter Zeitdruck, gemessen an Geschwindigkeit und Präzision, mit spielerischem Fortschritt und Wiederspielwert. Es ist keine Schul-Lernapp und keine Karteikartenanwendung. Zielgruppe: Mathe-Begeisterte (Social-Media-Kontext, „Quant-Interview“-Flair). Sprache: Englisch. Plattformen: iOS und Android (Capacitor) sowie die Web-Version (Vercel).

## 2. Verbindlicher Umfang 1.0

| # | Funktion | Kurzbeschreibung |
|---|---|---|
| U-01 | Classic | 30, 60 oder 90 s, so viele Aufgaben wie möglich |
| U-02 | Sprint | 10 Aufgaben, Zeit zählt |
| U-03 | Zen | ohne Uhr, Training, beliebig lang |
| U-04 | Daily | 20 gemischte Aufgaben, ein Versuch pro UTC-Tag, für alle gleiche Aufgaben (E6) |
| U-05 | Bot-Duell | 60 s gegen einen lokalen Bot, offline, klar als Bot gekennzeichnet |
| U-06 | Multiplikations-Engine | mathematisch korrekt, getestet (Abschnitt 4) |
| U-07 | Persönliche Bestwerte, Spielhistorie | lokal auf dem Gerät |
| U-08 | Tagesziel und Streaks | ein konsistentes Zeitmodell (Abschnitt 5) |
| U-09 | Benutzerkonten | Registrierung, Login, Passwort-Reset, **Kontolöschung in der App** |
| U-10 | XP und Ränge | serverseitig berechnet |
| U-11 | Leaderboards | Modus/Schwierigkeit/Zeit, Global-XP, Daily; nur serverseitig validierte Ergebnisse |
| U-12 | Teilen | Text und Bild (1080×1350) über das native Share-Sheet |
| U-13 | Sound und native Haptik | Sound abschaltbar; Haptik über die native API (iOS und Android) |
| U-14 | Offline-Gastmodus | Classic, Sprint, Zen, Bot-Duell, Übungs-Daily ohne Netz |
| U-15 | Totem-Oberfläche | vollständig nach `docs/DESIGN_SYSTEM.md`; funktional F-01 (ohne Startwerte und Typografie aus Abschnitt 6) und F-02–F-06; visuelle Owner-Abnahme E8 |
| U-16 | iOS-/Android-App | Capacitor-Hülle um die Web-App (E5) |

**Bedingt:** Der Community-Modus (bestehend, nur Web) ist in der App **ausgeblendet** (E4), bis ein ausreichender Aufgabenpool und ein sicherer Freigabeprozess existieren. Der Code bleibt erhalten.

**Nicht in 1.0 (Nicht-Ziele):** Online-Duelle, Matchmaking, Challenge-Links über den Server (E11) · Math-RPG · neue Rechenarten oder Modi · Achievements · Push-Erinnerungen · Werbung, Abos, In-App-Käufe, Monetarisierungs-SDKs (E10) · Administrationsplattform für Community · neue externe Tracking-Dienste.

## 3. Spielmodi: Regeln

Allgemein: Countdown 3-2-1 → Aufgabe `a × b` → Ganzzahl eingeben (Tastatur oder Numpad) → Enter → sofortiges Feedback (✓/✗ plus richtige Lösung) → nächste Aufgabe.

| Modus | Ende | Gewertet (mit Konto) | Pause (Verlassen-Dialog) |
|---|---|---|---|
| Classic | Uhr bei 0 | ja: Server-Session, Server-Zeit | **in gewerteten Sessions keine Pause**: die Uhr läuft weiter, der Dialog sagt das (Sprint 1, B-02) |
| Sprint | 10. Antwort | ja: Server-Zeit für das Leaderboard | wie Classic |
| Daily | 20. Antwort | ja, ein Versuch pro UTC-Tag (der Start zählt) | wie Classic |
| Zen | „Finish“-Button (Ergebnisbildschirm); „Quit“ verlässt ohne Ergebnis | nein (Training) | ja |
| Bot-Duell | 60 s | nein (lokal) | ja, Uhr und Bot stehen still |
| Community (nur Web) | 20. Antwort | nein | ja |

- **Gewertet vs. Training:** Gewertet ist eine Runde nur mit Konto, erfolgreich gestarteter Server-Session und erfolgreichem `submit_game`. Alles andere ist Training. Training erscheint nie im Leaderboard, und das UI sagt eindeutig, wenn ein Ergebnis nicht gespeichert wurde.
- **Gast-Daily (E6):** Gäste bekommen dasselbe Aufgaben-Set wie Kontoinhaber, sobald es vom Server ladbar ist. Startet ein Gast offline, spielt er ein deterministisches Übungs-Set, und das Ergebnis heißt eindeutig „Practice daily“ und wird nicht mit gewerteten Dailies verglichen (Share-Text inklusive).
- Regeln: Vor jeder Runde zeigt der 3-2-1-Bildschirm eine Regelzeile; gewertete Runden sagen dort, dass die Uhr nicht anhält.
- Abbruch: Verlassen über Dialog oder Zurück-Taste beendet die Runde ohne Wertung. Ein abgebrochener Daily-Versuch ist verbraucht.
- Hintergrund (Tab oder App): Trainingsrunden und Bot-Duell pausieren hinter ihrem Verlassen-Dialog, gewertete Runden laufen weiter.
- Rundenzeit: endet mit der letzten Antwort bzw. bei 0; die Feedback-Pause vor dem Ergebnis zählt nicht.
- Neustart: „Play again“ startet eine neue Runde mit frischem Zustand (nicht bei Daily und Community: deren Liste wird einmal gespielt). Das Teilen bezieht sich immer auf die letzte Runde.
- Gerätespeicher voll, gesperrt oder kaputt: Die Runde endet trotzdem mit Ergebnis; nur Historie und Bestwert werden dann nicht gespeichert.

## 4. Mathe-Engine

- Aufgabentyp: Multiplikation zweier ganzer Zahlen `a × b`, Lösung `a · b` (ganzzahlig, `Number.isSafeInteger`, ≤ 9 000 000 < 2³¹).
- Schwierigkeit (Faktoren je unabhängig gezogen, gleichverteilt):

| Stufe | Bereich | ausgeschlossen |
|---|---|---|
| easy | 11–49 | Vielfache von 10 |
| medium | 51–99 | Vielfache von 10 |
| hard | 101–3000 | Vielfache von 100 |
| mixed (Daily) | 40 % easy, 40 % medium, 20 % 101–999 (ohne Vielfache von 100) | |

- Alle Erzeuger (Client, Bot, Duell-Server, SQL) nutzen dieselben Bereiche. Ein Paritätstest bricht ab, wenn eine Kopie abweicht.
- Antwortvalidierung (`Questions.parseAnswer`/`sanitizeInput`): Das Eingabefeld nimmt nur Ziffern und ein führendes Minus an. Gewertet wird eine ganze Zahl. Leere oder unvollständige Eingaben (nur `-`) werden ignoriert. Negative Zahlen und Werte außerhalb von int32 sind immer falsch (Werte außerhalb von int32 schickt der Client als `-1`).
- Punkte: richtige Antwort `10 × (floor(streak / 3) + 1)` (streak **nach** der Antwort), falsche Antwort 0 Punkte und streak = 0. Client und Server rechnen identisch. Gewertet wird nur die Server-Rechnung.
- Level im Spiel: kosmetisch, +1 je 5 richtige Antworten (nicht in Daily/Community).
- Reproduzierbarkeit: Das Daily-Set ist pro UTC-Datum fest. Gäste und Kontoinhaber teilen es (E6). Das Offline-Übungs-Set ist seeded deterministisch.

## 5. Fortschritt

- **XP:** Summe der serverseitig berechneten Scores gewerteter Runden. **Ränge:** Bronze 0 · Silver I 1000 · Silver II 2500 · Gold 5000 XP.
- **Streaks:** ein Zeitmodell, UTC-Tag (wie Daily-Reset und Server). Tages-Streak (Konto) = Tage in Folge mit gewerteter Runde. Spiel-Streak und Tagesziel (lokal, auch Gast) nutzen denselben UTC-Tag (Sprint 3, B-04).
- **Bestwerte:** pro Modus, Schwierigkeit und Zeit lokal. Sprint: schnellste Zeit; sonst höchster Score. Eine Runde zählt erst ab einer Antwort.
- **Historie:** die letzten 20 Runden lokal, mit bis zu 30 Aufgaben pro Runde.

## 6. Konten, Backend, Sicherheit

- Supabase-Auth (E-Mail/Passwort, mindestens 8 Zeichen). Benutzername `^[A-Za-z0-9_]{3,20}$`, eindeutig (ohne Groß-/Kleinschreibung), mit Filter gegen anstößige und offiziell wirkende Namen; Meldeweg „Report this name“ im Profil anderer Spieler (D-020).
- Fehler in Klartext, nie der rohe Server-Text. Keine Anfrage hält die App länger als 8 s auf; Abmelden gelingt auch ohne Server (D-022).
- **Kontolöschung:** in der App (Rang und Name oben rechts → Profil → „Delete account“), nur das eigene Konto, nach Bestätigung; löscht Auth-User, Profil, Scores, Daily-Scores und Sessions. Eingereichte Community-Aufgaben verlieren den Bezug (`on delete set null`).
- Schreiben nur über RPCs mit `auth.uid()`; RLS auf allen Tabellen; interne Tabellen ohne direkten Zugriff.
- Bekannte, akzeptierte Grenze: Die Aufgaben gehen an den Client, ein Skript kann bis zur serverseitigen Plausibilitätsgrenze (Sekunden pro richtige Antwort) punkten. Dokumentiert in `docs/ARCHITECTURE.md` (Abschnitt Wettbewerbsintegrität).
- Ein funktionierendes, hinreichend zuverlässiges Backend ist Voraussetzung, damit Online-Funktionen in der Store-Version angeboten werden (E7).

## 7. Plattform

- Die App enthält alle Dateien lokal (kein CDN), funktioniert offline für die Gast-Modi und behandelt Netzwerkfehler kontrolliert (Hinweis statt Absturz).
- Native Integration: Haptik, Share-Sheet, App-Hintergrund → Pause von Trainingsrunden, Android-Zurück-Taste, Safe Areas, Statusleiste, Splash/Icons, Deep Link für den Passwort-Reset.
- Die Web-Version bleibt erhalten (Vercel, PWA).

## 8. Akzeptanz (Release-Gate 1.0)

- Alle U-01–U-16 erfüllt und durch Tests oder dokumentierte manuelle Prüfung belegt (`docs/QA_CHECKLIST.md`).
- `cd tests && npm run check` grün. Android-Debug-Build lokal gebaut. iOS-Build über den vorbereiteten Cloud-Workflow (sofern freigegeben).
- Keine offenen Critical/High-Befunde in `docs/audits/`.
- Externe Blocker vollständig in `docs/RELEASE_CHECKLIST.md`.
