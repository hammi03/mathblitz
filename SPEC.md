# QuantQuiz – Spezifikation Release "Arcade"
Stand: 2026-11-17 · Version 1 · Repo: `hammi03/mathblitz` (Deploy: quantquiz.vercel.app)

## 1. Zweck

QuantQuiz ist eine englischsprachige Kopfrechen-Web-App (Multiplikation, Modi Classic, Sprint, Zen, Daily, Community, Duell gegen Bot). Dieses Release macht zwei Dinge:

1. **Neues, verspielteres und stärker gamifiziertes Design** über die ganze App (Look, Bewegung, Feedback). Zielgruppe sind Mathe-Nerds aus TikTok-Videos; die App muss in Bildschirmaufnahmen auf dem Handy gut aussehen.
2. **Duell und Teilen aufpolieren:** Bot-Duell, Teilen-Button, Share-Karte und Challenge-Link werden gegen die Soll-Abläufe dieser Spec geprüft; gefundene Fehler werden behoben.

Kern-Flow bleibt: Modus wählen → 60 s bzw. 10/20 Fragen rechnen → Ergebnis → teilen oder nochmal.

## 2. Nicht-Ziele

- **Punkte-Ökonomie** (Punkte schalten Lessons frei, Zufallsbonus, werbefreie Zeit), KI-Lessons, Werbung, Monetarisierung: eigenes Release. Hier nur visuelles und akustisches Feedback für das, was es schon gibt.
- **Online-Duelle:** `DUELS_ONLINE` bleibt `false`, `server/` und `js/duel-client.js` (Socket-Teil) werden nicht angefasst. Bot-Duell und Fehlerpfade müssen weiter funktionieren.
- **Supabase und Server:** keine Änderung an `supabase-*.sql`, `server/`, an den Schlüsseln in `js/config.js` oder an den Aufrufen in `js/db.js`. Konten, XP, Ränge, Leaderboard, Streaks verhalten sich unverändert.
- **Push-Erinnerungen** (`PUSH_REMINDERS` bleibt `false`).
- **Neue Sprache:** App bleibt komplett Englisch.
- **Framework, Bundler, Build-Schritt:** bleibt Vanilla-JS ohne Build. Keine neuen Laufzeit-Abhängigkeiten, keine neuen externen Origins (bestehend: jsdelivr für supabase-js und socket.io-client, Supabase, Vercel Analytics).
- **Neue Analytics-Events oder Tracking:** bestehende `track()`-Aufrufe und Eigenschaften bleiben unverändert.
- **Neuer Name, neue Domain.**

## 3. Nutzer & Kern-Flows

- **Gast (Standard):** öffnet die App, spielt ohne Konto Sprint/Classic/Zen/Daily, teilt das Ergebnis, startet ein Duell gegen den Bot.
- **Angemeldeter Spieler:** wie Gast, zusätzlich XP, Rang, Leaderboard, Profil. Nicht Gegenstand von Änderungen.
- Flow A (Spielrunde): Menü → Modus/Schwierigkeit → Countdown → Fragen beantworten (Tastatur oder Numpad) → Ergebnis mit Verdict → Teilen / Nochmal / Menü.
- Flow B (Duell): Menü → "Duel the bot" → Suchphase → Gegner gefunden + Countdown 3-2-1-GO → 60 s Duell → Ergebnis → "Duel again" / Menü. Aufgeben per Dialog, Uhr steht still.
- Flow C (Teilen): Ergebnis → Share → Bild+Text (wenn der Browser es kann), sonst Text, sonst Zwischenablage, sonst Kopier-Dialog.

## 4. Datenmodell

Keine Änderung. Gespeichert wird weiterhin in Supabase (angemeldet) bzw. `localStorage` (Gast-Daily `quantquiz_guest_daily`, Verlauf `quantquiz_history`, Sound `quantquiz_sound`, Einstellungen). **Keine neuen Schlüssel.**

## 5. Funktionale Anforderungen

### F-01 Neues Design-System (Muss)

- Verhalten: Alle Screens und Overlays (Menü, Spiel, Ergebnis, Leaderboard, Verlauf, Duell mit allen drei Phasen, Profil-/Auth-/Submit-Modal, App-Dialog, Toast, Impressum, Datenschutz) nutzen ein neues Token-Set und neue Typografie. Siehe Abschnitt 6 für Richtung und Startwerte.
- Akzeptanzkriterien:
  - AK-01.1 `css/style.css` definiert Farben, Schriften, Radien und Schatten ausschließlich im `:root`-Block. Außerhalb davon kommen keine Farbwerte (`#…`, `rgb(`, `hsl(`) vor, ausgenommen `rgba()`-Varianten, die aus Tokens abgeleitet sind und in einem Kommentar benannt werden. Prüfung: Skript `tests/tokens.test.js`.
  - AK-01.2 Jedes Text/Hintergrund-Paar aus der Tabelle in Abschnitt 6 erreicht mindestens 4,5:1 (großer Text ab 24 px oder 19 px fett mindestens 3:1). Prüfung: `tests/contrast.test.js` rechnet aus den Tokens.
  - AK-01.3 Keine Änderung der `id`-Attribute, die JS benutzt, ohne dass der JS-Code im selben Meilenstein mitgeändert wird. Prüfung: Playwright-Flows aus Abschnitt 8 laufen grün.
  - AK-01.4 Keine horizontale Scrollleiste auf irgendeinem Screen bei 320×568, 360×640, 390×844, 768×1024 (`document.documentElement.scrollWidth <= innerWidth`). Prüfung: `tests/layout.spec.js`.
  - AK-01.5 Schriften sind selbst gehostet (`fonts/*.woff2` plus OFL-Lizenztext in `fonts/`), keine Google-Fonts-Einbindung. Jede neue Schrift hat `font-display: swap` und steht im `preload` bzw. im SW-Precache, wenn sie über dem Falz gebraucht wird.
  - AK-01.6 `manifest.webmanifest` (`theme_color`, `background_color`) und `<meta name="theme-color">` passen zur neuen Hintergrundfarbe.
  - AK-01.7 `sw.js`: `CACHE`-Name gegenüber dem Stand der Basis erhöht (`main` hat `quantquiz-v13`, `feat/password-reset` schon `quantquiz-v14`) und die Precache-Liste enthält alle neuen Dateien.
- Edge-Cases: Schrift lädt nicht (Fallback-Stack lesbar, Layout nicht kaputt); Browser ohne `color-mix`/neuere CSS-Funktionen (Fallback oder nicht benutzen); sehr lange Spielernamen im Duell-Kopf und Leaderboard brechen das Layout nicht.

### F-02 Gamifiziertes Feedback (Muss)

- Verhalten: Das Spielen fühlt sich lebendiger an. Bestehende Hilfen (`UI.flashCard`, `showCombo`, `spawnScorePop`, `flashLevelUp`, `showRankUp`, `confetti`, `countUp`, `Sound`) werden visuell neu gestaltet und ergänzt:
  - richtige Antwort: kurzer Impuls auf Karte und Score, Score-Pop mit Combo-Faktor
  - falsche Antwort: Shake der Eingabe, Auflösung der richtigen Antwort gut lesbar
  - Streak-/Combo-Anzeige im Spiel: sichtbarer Fortschritt bis zum nächsten Multiplikator (`STREAK_BONUS_EVERY = 3`)
  - Ergebnis-Screen: Verdict-Zeile, hochzählender Score, Konfetti bei neuem Bestwert; Duell-Ergebnis mit eigener Siegen/Niederlage-Gestaltung
  - Haptik gibt es schon (`Sound.vibrate` in `js/sound.js`, unabhängig vom Mute-Schalter). Sie bleibt, und neue Effekte nutzen sie dort, wo sie passt (Combo-Stufe, Rang-Aufstieg), ohne neuen Schalter.
- Akzeptanzkriterien:
  - AK-02.1 Mit `prefers-reduced-motion: reduce` laufen keine CSS-Animationen und kein Konfetti. Prüfung: Playwright mit `reducedMotion: 'reduce'`, Erwartung: `getComputedStyle(el).animationName === 'none'` für die Feedback-Elemente und kein `.confetti` im DOM nach Spielende.
  - AK-02.2 Bedeutung hängt nie nur an Farbe: richtig und falsch unterscheiden sich zusätzlich durch Symbol/Text ("✓ Correct +N" bzw. "✗ Wrong, it's N" bleiben erhalten).
  - AK-02.3 Spielablauf, Punkte, Combo-Logik und Timer verhalten sich exakt wie vorher. Prüfung: `tests/game.test.js` (Unit auf `js/game.js`) deckt Scoring, Streak-Multiplikator, Level, Sprint-Ende ab und ändert sich nicht.
  - AK-02.4 Eingabe bleibt flüssig: Zwischen Tippen und sichtbarem Feedback liegen im Playwright-Lauf keine Layout-Sprünge (Frage und Eingabefeld ändern ihre Position beim Feedback nicht um mehr als 2 px).
  - AK-02.5 Der bestehende Sound-Schalter wirkt weiter; neue Effekte spielen keinen Ton ab, wenn Sound aus ist.
  - AK-02.6 Vibration für neue Effekte läuft ausschließlich über `Sound.vibrate`; ohne `navigator.vibrate` entsteht kein Fehler.
- Edge-Cases: Schnelles Mehrfach-Enter (kein doppelter Effekt); Tab im Hintergrund; Effekte stapeln sich bei sehr schnellen Antworten nicht unbegrenzt (maximal 3 Score-Pops gleichzeitig im DOM).

### F-03 Share-Karte im neuen Design (Muss)

- Verhalten: Das 1080×1350-Bild aus `js/share-card.js` folgt dem neuen Design und liest seine Farben und Schriften zur Laufzeit aus den CSS-Tokens (`getComputedStyle(document.documentElement)`), statt sie doppelt einzukodieren. Share-Text (`buildShareText`) bleibt inhaltlich unverändert.
- Akzeptanzkriterien:
  - AK-03.1 In `js/share-card.js` kommt kein Hex-Farbwert mehr vor.
  - AK-03.2 Die Karte rendert für alle Modi (daily, sprint, classic, zen, community) ohne Fehler und mit nichts außerhalb des Bildes (Playwright ruft `ShareCard.render` mit Beispieldaten für jeden Modus auf, prüft Blob-Typ `image/png` und Maße 1080×1350; Screenshots zur Sichtprüfung im Review).
  - AK-03.3 Sehr lange Werte (z. B. Headline "12345", Zeit "123.4s", 4 Stat-Spalten) laufen nicht über den Rand.
  - AK-03.4 Share-Text endet weiterhin mit `Beat me: <url>` und die URL enthält `utm_source=share` und `utm_campaign=<modus>`.

### F-04 Duell und Teilen: Soll-Abläufe prüfen und Fehler beheben (Muss)

- Verhalten: Die folgenden Abläufe sind das Soll. Alles, was davon abweicht, ist ein Fehler und wird behoben (mit einem Regressionstest je Fehler). Konkrete Fehler sind dem Spec-Autor nicht bekannt; die App wurde beim Schreiben nur gelesen, nicht ausgeführt.
- Akzeptanzkriterien Duell (Bot):
  - AK-04.1 "Duel the bot" im Menü führt über Suchphase (1,2–1,8 s) zum Label "Online duels are coming soon. Warm up against our bot!", Gegnername mit 🤖, Countdown 3, 2, 1, GO!, dann Duell-Screen.
  - AK-04.2 Eine richtige Antwort erhöht den eigenen Score um `10 × (floor(streak/3)+1)` (streak nach der Antwort); eine falsche setzt den Streak auf 0 und gibt 0 Punkte. Die nächste Frage erscheint nach der Antwort.
  - AK-04.3 Der Timer läuft von 60 auf 0 (eine Anzeige pro Sekunde), der Fortschrittsbalken fällt synchron, ab ≤ 20 s färbt sich die Uhr warnend.
  - AK-04.4 Nach 0 s erscheint das Ergebnis mit "Victory!", "Defeat" oder "Draw!" passend zum Punktestand und mit beiden Punktzahlen und Richtig-Zählern.
  - AK-04.5 Aufgeben: Der Dialog "Give up this duel?" pausiert Uhr und Bot (gemessen: nach 3 s Dialog ist die Restzeit unverändert). "Keep playing" setzt fort, "Give up" führt ins Menü und zählt als Niederlage. Der Eingabefokus kehrt zurück.
  - AK-04.6 "Cancel" in der Suchphase und "Menu" im Ergebnis stoppen alle Timer (nach Verlassen des Duell-Screens läuft keine weitere Bot-Aktivität; prüfbar über ausbleibende `opponent_update`-DOM-Änderungen und fehlende Konsolenfehler).
  - AK-04.7 "Duel again" startet sauber ein neues Duell mit zurückgesetztem Score, Uhr und Eingabe.
  - AK-04.8 Doppeltes Enter bzw. doppelter Tipp auf Enter wertet nur eine Antwort.
  - AK-04.9 Bot-Duelle senden nichts an Supabase (keine Requests an `*.supabase.co` während eines Duells).
- Akzeptanzkriterien Teilen:
  - AK-04.10 Der Share-Button erscheint auf dem Ergebnis-Screen jedes Modus. Im Daily ist er der primäre Button, "Play again" ist dort ausgeblendet.
  - AK-04.11 Mit `navigator.canShare({files})` und `navigator.share` vorhanden wird `navigator.share({ files: [PNG], text })` aufgerufen; Dateiname `quantquiz-result.png`.
  - AK-04.12 Ohne Datei-Teilen, aber mit `navigator.share`: Aufruf mit nur `text`. Ohne `navigator.share`: Text landet in der Zwischenablage, der Button zeigt 2 s "Copied! ✓", danach wieder "↗ Share".
  - AK-04.13 Wenn auch die Zwischenablage fehlschlägt: Kopier-Dialog mit markiertem Text und Copy-Button.
  - AK-04.14 Abbruch des Share-Sheets (`AbortError`) zeigt keinen Fehler und ändert den Button nicht.
  - AK-04.15 Das Ergebnis lässt sich erneut teilen, nachdem man "Play again" gespielt hat, und das Bild gehört zur letzten Runde (nicht zur vorherigen).
  - AK-04.16 Die Share-Karte wird vor dem Tippen vorbereitet (`prepareShareCard`), damit iOS das Share-Sheet nach dem Tap öffnet; ein Tap auf Share direkt nach Ergebnisanzeige führt auch dann zu einem Share, wenn die Karte noch nicht fertig ist (Fallback auf Text).
- Edge-Cases: Spieler wechselt mitten im Duell den Tab; Browser-Rück-Taste im Duell; Bildschirm sehr schmal; Gast ohne Namen ("You").

### F-05 Testinfrastruktur (Muss)

- Verhalten: Ein isolierter Testordner `tests/` mit eigener `package.json` (damit Vercel und der Deploy unberührt bleiben). Unit-Tests mit `node:test` für die reine Logik (`js/game.js`, `js/bot-duel.js`, `js/daily.js`, die über `vm` geladen werden), Playwright für Abläufe und Layout, Skripte für Token- und Kontrastprüfung.
- Akzeptanzkriterien:
  - AK-05.1 `npm test` im Ordner `tests/` führt alles aus und endet mit Exit-Code 0.
  - AK-05.2 Die Tests starten einen lokalen statischen Server auf freiem Port und beenden ihn wieder.
  - AK-05.3 Die Tests blockieren Requests an `*.supabase.co` (kein Schreiben in die Produktion, keine Konten, nur Gast-Pfad).
  - AK-05.4 Die App bleibt als Gast spielbar, wenn Supabase nicht antwortet: Sprint spielen, Ergebnis sehen, Teilen auslösen. Schlägt das fehl, ist es ein Fehler nach F-04.
  - AK-05.5 `tests/` enthält kein Geheimnis und keinen Zugriff auf die Produktion.

### F-06 App-Icons, OG-Bild, Favicon passend zum neuen Design (Soll)

- Verhalten: `icons/qq.svg`, `icons/qq-mark.svg` und die PNG-Varianten inkl. `og-image.png` erhalten die neue Palette. Form des Zeichens bleibt erkennbar.
- Akzeptanzkriterien:
  - AK-06.1 Alle bisherigen Dateinamen bleiben bestehen (kein toter Link), Größen unverändert.
  - AK-06.2 Das Maskable-Icon hat die Sicherheitszone (Motiv im inneren 80 %-Kreis).
  - AK-06.3 `og-image.png` ist 1200×630 und enthält den Namen "QuantQuiz" lesbar.

## 6. UI & Zustände

**Designrichtung "Arcade Night":** dunkler Indigo-Grund, kräftige, gesättigte Akzente, dicke runde Formen, taktile Buttons (kräftiger unterer Rand beim Drücken), federnde Bewegung, große Ziffern. Die App soll sich anfühlen wie ein kleines Spiel, nicht wie ein Lerntool. Sie bleibt trotzdem ruhig genug zum Rechnen: Eingabe und Frage haben immer den höchsten Kontrast und die größte Fläche, Effekte spielen am Rand der Aufmerksamkeit.

**Startwerte für die Tokens** (alle Kontraste vorab gerechnet; der Build darf nachjustieren, solange AK-01.2 hält):

| Token | Wert | Verwendung |
|---|---|---|
| `--bg` | `#15102E` | Seitenhintergrund |
| `--surface` | `#211A47` | Karten |
| `--surface-2` | `#2E2561` | erhöhte Flächen, Hover |
| `--inset` | `#0F0B24` | Eingabefelder |
| `--text` | `#F7F4FF` | Text (16,9:1 auf bg) |
| `--muted` | `#B8AEE0` | Zweittext (6,5:1 auf surface-2) |
| `--hit` | `#4DFFB4` | richtig, primäre Aktion (14,2:1) |
| `--miss` | `#FF5C8A` | falsch (4,6:1 auf surface-2) |
| `--spark` | `#FFD23F` | Streak, Bonus, Zeit läuft aus (9,4:1) |
| `--duel` | `#6FA8FF` | Gegner, Info (5,6:1) |
| `--violet` | `#A78BFF` | Ränge, sekundärer Akzent (5,0:1) |

Dunkler Text auf `--hit`, `--spark`, `--duel` und `--miss` ist `--bg` (6,2:1 bis 14,2:1).

**Typografie:** Fließtext und UI weiter `Atkinson Hyperlegible Next` (bewusst gewählt wegen Lesbarkeit). Als neue Zahlen-/Titelschrift eine runde, kräftige Display-Schrift unter SIL-OFL, selbst gehostet (z. B. Lilita One oder Baloo 2; vor der Nutzung Lizenz prüfen und OFL-Text ablegen). Ziffern im Spiel mit `font-variant-numeric: tabular-nums`, damit Zahlen beim Zählen nicht springen.

**Formen und Bewegung:** größere Radien als bisher (Karten 24 px, Buttons 18 px), Federkurve für Einblendungen (`cubic-bezier(.34,1.56,.64,1)`), Dauer kurz (120–400 ms) außer Konfetti und Score-Zählen.

**Screens und Zustände:** Jeder Screen hat die Zustände leer, lädt, Fehler, Erfolg, soweit zutreffend (Leaderboard leer/lädt/Fehler, Verlauf leer, Duell Suche/Aktiv/Ergebnis/Problem). Der Fehler-/Verbindungs-Zustand im Duell ("Connection lost", "Disconnected") bleibt erhalten und im neuen Design lesbar.

**Responsive:** mobil zuerst, Inhaltsbreite bleibt höchstens 460 px zentriert; Touch-Ziele mindestens 44×44 px; Numpad nur bei grobem Zeiger (`pointer: coarse`) wie bisher.

**Bedienbarkeit:** Tastaturbedienung der Hauptaktionen und der Dialoge unverändert (Fokus-Management über `UI.focusHeading`, `inert` auf nicht aktiven Screens).

## 7. Nicht-funktionale Anforderungen

- **Sicherheit:** Eingaben bleiben escaped (`escapeHtml`); kein neues `innerHTML` mit Nutzerdaten. Keine Schlüssel in neuen Dateien.
- **Datenschutz:** keine neuen externen Origins, keine Cookies, kein neues Tracking. Schriften lokal. Datenschutzerklärung muss nicht angepasst werden; sollte eine neue Funktion `localStorage` oder sonst etwas auf dem Gerät speichern, steht das im Abschlussbericht.
- **Performance:** keine Bibliothek für Effekte; Effekte per CSS und kleinem DOM-Code. Erste sichtbare Darstellung (Menü) bei langsamem 4G unter 2,5 s. Gesamtgröße neuer Schriftdateien höchstens 120 kB.
- **Barrierefreiheit:** WCAG-AA-Kontraste, `prefers-reduced-motion`, ARIA-Rollen der bestehenden Dialoge/Live-Regionen bleiben.
- **Sprache:** Englisch.
- **Browser:** aktuelle Versionen von Safari iOS, Chrome Android, Chrome/Firefox/Safari Desktop.

## 8. Verifikation

- **Unit (`node --test`):** `tests/game.test.js` (Scoring, Streak, Level, Sprint-Ende, Fragen-Generator nach Schwierigkeit), `tests/bot-duel.test.js` (Ablauf-Events, Pause/Resume verschiebt Uhr und Bot, Forfeit), `tests/tokens.test.js`, `tests/contrast.test.js`.
- **Playwright (Chromium, Mobil-Viewport, Gast, Supabase blockiert):**
  - V-01 Sprint durchspielen → Ergebnis-Screen → Share sichtbar.
  - V-02 Share-Varianten mit gestubbtem `navigator.share`/`canShare`/`clipboard` (AK-04.11–04.14).
  - V-03 Bot-Duell vollständig mit `page.clock`, damit 60 s nicht in Echtzeit laufen (AK-04.1–04.9).
  - V-04 `reducedMotion` (AK-02.1).
  - V-05 Layout/Overflow bei den vier Viewports (AK-01.4) mit Screenshots aller Screens in `tests/screenshots/` zur Sichtprüfung.
  - V-06 Netzwerk-Check: alle Requests gehen nur an die eigene Origin, jsdelivr, Supabase (blockiert) oder `/_vercel/` (AK-05.3).
- **Pro in F-04 gefundenem Fehler:** ein Regressionstest, der vorher rot war und nachher grün ist.
- **Definition of Done:** Alle Muss-AK erfüllt und belegt; `npm test` in `tests/` grün; App von Hand im Browser gestartet und Flow A, B, C durchgespielt; Screenshots der Screens liegen vor; `spec-reviewer` meldet keine offenen Muss-Befunde; Abschlussbericht mit Annahmen und Schwächen.

## 9. Module & Schnittstellen

Nicht benötigt: Ein bauender Agent. Die Arbeit hängt an den gemeinsamen Dateien `css/style.css` und `index.html`, paralleles Arbeiten würde nur Konflikte erzeugen.

## 10. Annahmen & offene Punkte

- A-01 Persistenz und Konten bleiben, wie sie sind (Supabase + `localStorage`). Die früher gestellte Frage "nur lokal" war falsch gestellt, der Bestand hat schon Konten.
- A-02 Mit "anderes Design, verspielter, stärker gamifiziert" ist **Look und Feedback** gemeint, nicht die Punkte-Ökonomie aus dem Oktober-Plan (siehe Nicht-Ziele). Wenn doch: eigenes Release.
- A-03 Den Namen der neuen Display-Schrift wählt der Build unter OFL; die Startpalette ist verbindlich, solange AK-01.2 hält, sonst mit Begründung anpassen.
- A-04 Die Tests liegen in einem eigenen Ordner mit eigener `package.json`, damit Vercel weiter eine rein statische Seite ausliefert.
- A-05 `socket.io-client` wird weiter vom CDN geladen, obwohl `DUELS_ONLINE=false`. Entfernen wäre eine Optimierung außerhalb dieses Releases; als Hinweis im Abschlussbericht erwähnen.
- A-06 **Offen, vom Auftraggeber zu liefern:** Fehler, die er selbst bei Duell und Teilen gesehen hat (Gerät, Browser, Schritte). Bis dahin sind F-04-Fehler nur das, was die Soll-Abläufe aufdecken.
- A-07 Die Analyse für diese Spec stützt sich auf den Stand von `main` (Merge PR #3 `fix/in-app-dialogs`), per Shallow-Clone gelesen. Der lokale Klon liegt auf `feat/password-reset`, 7 Commits vor `main` (Passwort-Reset, Anpassungen in `index.html`, `css/style.css`, `js/main.js`, `js/db.js`, `js/ui.js`, `sw.js`). Dieser Teil wurde nicht geprüft.
- A-08 **Offen, vom Auftraggeber zu klären:** Auf welcher Basis läuft das Release? Empfehlung: erst `feat/password-reset` nach `main` mergen und dann von `main` abzweigen. Sonst gibt es Merge-Konflikte in genau den Dateien, die dieses Release am stärksten ändert (`css/style.css`, `index.html`, `sw.js`).
