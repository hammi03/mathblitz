# QuantQuiz – Design-System „Totem“

Stand 2026-12-04 (Sprint 4.1, WP4.1.3 und Finish-Review WP4.1.4). Ersetzt „Arcade Night“ (D-037). **Die einzige Quelle der Werte ist der `:root`-Block in `css/style.css`.** Dieses Dokument erklärt Rollen und Regeln und nennt Werte nur zur Orientierung. Die Richtungsvorgabe steht in `.impeccable/surfaces/index-html.md`, der Produktkontext in `PRODUCT.md`, der vom Owner genehmigte Prototyp in `docs/design/totem/`. Funktionale Akzeptanzkriterien (Combo, Score-Pops, Reduced Motion, Share-Karte auf Tokens, Icons) stehen weiter in `docs/specs/ARCADE_DESIGN_SPEC.md` (F-02–F-06); deren Farben, Schriften und Radien gelten nicht mehr.

## Leitidee

Ein Instrument statt einer App mit Karten: ein emailliertes Preisschild mit Siebensegment-Fenstern, wie an einer Tankstelle. **Weiße Schilder benennen, schwarze Fenster zeigen Zahlen, Stahl- und Pumpentasten handeln.** Jede Zahl hat ein festes Fenster, in dem nur die Segmente wechseln; nichts springt, nichts leuchtet. Die Aufgabe hat immer das größte Fenster.

Bewusst vermieden: dunkle Neon-Karten, Glow, Verläufe, Glassmorphism, die Kennzahl-Kachel-Schablone, Emoji als Icons.

## Bauteile

| Bauteil | Aussehen | Wofür |
|---|---|---|
| Gehäuse | Emaille-Blau `--bg`, vertieft `--surface`, `--surface-2` | Seite, Streifen, ruhige Tasten |
| Schild (Plate) | `--plate` mit `--ink`, Barlow Condensed 800, Versalien | Namen: Modus, Label, Titel, Dialoge, Toast |
| Fenster (Window) | `--inset` mit `--shadow-well` | jede Zahl, die Aufgabe, die Antwort |
| LED | DSEG7 Classic in `--led`, darunter die unbeleuchteten Segmente `--led-ghost` | Ziffern; `--led-dim` = an, aber nicht gewählt; `--led-red` = Fehler, verpasst, letzte 10 s. Andere Segmentfarben gibt es nicht |
| Stahltaste | `--steel`, sichtbare Kante `border-bottom: 4px var(--steel-edge)`, weicher Schatten `--shadow-key` | Ziffern, Daily, Duell, Sekundäraktionen |
| Pumpentasten | Gelb `--pump` = Clear · Grün `--go` = Start, Enter, Play again · Rot `--alarm` = neuer Bestwert | Hauptaktionen |
| Ruhige Taste | Umriss `--hairline-2` auf Emaille | Quit, Back, Menu, Sign in |
| Lampe | runder Punkt, aus = `--inset`, an = `--spark` | Tagesziel, Combo-Fortschritt, Suche im Duell |
| Tastenfenster | kleines Fenster in einer Stahltaste (`.key-window`) | Daily: Streak; Duell: 60 |
| Marke | gezeichneter Haken/Kreuz (`.mark`, CSS-Maske in der Textfarbe), die Glyphe ✓/✗ bleibt im Text | Urteil, Duell-Zähler, Verlauf, Statusmeldungen; Share-Karte als Canvas-Striche |
| Bot-Schild | kleines Tinten-Schild „Bot“ (`.bot-tag`), 🤖 bleibt im Text | Bot-Name im Duell |

Gedrückt sinkt eine Taste um 3 px, die Kante wird 1 px. Schatten haben immer Versatz und Unschärfe; harte Versatzschatten gibt es nicht.

## Farbrollen

| Token | Rolle |
|---|---|
| `--bg` `#1C4692` | Emaille, Seitengrund; Manifest und `theme-color` |
| `--text` / `--muted` | Schrift auf Emaille (8,1:1 / 6,4:1) |
| `--hit` / `--miss` | richtig / Fehler **auf Emaille** (z. B. Speicherstatus) |
| `--hit-ink` / `--miss-ink` / `--warn-ink` | richtig / Fehler / Warnung **auf Schildern** (Dialoge, Auth, Submit) |
| `--spark` | Bernstein: gewählter Modus, Lampen, Fokusring, Warnungen |
| `--duel` | der Gegner |
| `--violet` | Ränge (Altlast, auf Emaille noch zulässig) |
| `--rank-bronze/-silver/-silver2/-gold` | Rangschilder, Schrift `--ink` |
| abgeleitete `rgba()` | Linien, Scrims, Schatten; im Kommentar dem Basis-Token zugeordnet |

`contrast.test.js` prüft jedes benutzte Paar auf ≥ 4,5:1 (Schilder, Fenster, Tasten, Rangschilder). Bernstein steht nie auf `--surface-2`. JS setzt Farben nur über Tokens; `tokens.test.js` prüft, dass jedes Token definiert ist.

## Typografie

- **DSEG7 Classic** (OFL, 5 KB) für Ziffern, über `unicode-range` nur 0–9, Minus, Punkt, Doppelpunkt, Leerzeichen. Alles andere (Einheiten wie „s“, „pts“, „%“, „×“) fällt auf Barlow Condensed zurück. Zahlen bleiben echter Text, für Tests und Screenreader.
- **Barlow Condensed** 600/800 (+ 800 kursiv für die Wortmarke) für Schilder, Tasten, Titel.
- **Barlow** 400/600 für Fließtext (Dialoge, Rechtstexte).
- Unbeleuchtete Segmente: `ui.js` schreibt den Text jeder `.led` mit allen Ziffern als „8“ in `data-ghost`; CSS zeichnet ihn dahinter (`content: attr(data-ghost) / ""`, für Screenreader leer). Ein `MutationObserver` hält ihn aktuell. Das Antwortfeld hat ein festes „8888888“ dahinter.
- Aufgabe: `UI.renderProblem()` setzt zwei Fenster-Zahlen und das Rechenzeichen als kleines Schild; `textContent` bleibt „a × b“. `data-digits` (Stellenzahl) wählt die Schriftgröße in Container-Einheiten, damit auch 2999 × 2998 ins Fenster passt.

## Form und Bewegung

- Radien: `--r-lg` 8 px (Fenster, Dialoge), `--r-md` 6 px (Schilder, Tasten), `--r-sm` 4 px (kleine Schilder, Lampen).
- Bewegung ist Schalten, nicht Federn: `steps()` für Blinken (Countdown-Selbsttest, letzte 5 Sekunden, Bestwert dreimal aus und an), kurze Übergänge ≤ 0,3 s.
- `prefers-reduced-motion: reduce` schaltet alle Animationen und Übergänge ab; Score-Pops und Splitter entfallen (V-04, D-033). Hover nur unter `@media (hover: hover)` (D-034).

## Feedback

- Richtig: Aufgaben- und Score-Fenster pulsieren einmal mit einem Bernsteinrahmen (`steps`), Score-Pop als kleine Anzeige links im Antwortfenster (höchstens 3), Urteilsschild „✓ Correct +N“ unter der Tafel, Ton, Haptik.
- Falsch: das Antwortfenster ruckt, die Eingabe steht in `--led-red`, Schild „✗ Wrong, it's N (a × b)“ bleibt bis zur nächsten Eingabe (D-032); ein noch sichtbarer Score-Pop verschwindet. Bedeutung immer über Marke und Text, nie nur Farbe; keine grünen oder roten Fensterrahmen.
- Combo: Multiplikator-Schild und drei Lampen links im Score-Fenster; ab ×2 leuchtet das Schild.
- Zeit: Fenster in `--led`, letzte 10 s `--led-red`, letzte 5 s Blinken. Sprint/Daily zeigen „Done 4/10“ im selben Fenster; eine eigene Balkenanzeige hat nur das Duell.
- Neuer Bestwert: rotes Titelschild „New best!“, die Zahl blinkt dreimal wie eine Uhr nach Stromausfall, Segment-Splitter in den LED-Farben fliegen heraus.
- Rang-Aufstieg: ein Überschrift-Schild „Ranked up: Silver II“ fällt herunter; derselbe Satz geht an die Live-Region.

## Bildschirme

- Menü: Markenschild (Q-Fenster, Wortmarke, Ton, Konto), Tagesstreifen (Lampen + Tagesfenster), Modus-Zeilen (Schild + Fenster; gewählt = Bernstein-Schild mit Lampe vor dem Namen, Fenster hell), Daily-Taste (Streak-Fenster), Duell-Taste (Fenster 60), Zeittasten, Schwierigkeit eingeklappt, darunter in Daumenreichweite die grüne Play-Taste mit Bestwert-Fenster (D-044), zuletzt Leaderboard und History.
- Runde: Tastenreihe (Quit, Finish, Ton) oben, darunter die Tafel: je Zeile ein Schild (31 %, 29 % unter 380 px) und ein Fenster – TIME, PROBLEM (größtes Fenster, wächst auf hohen Handys), ANSWER, SCORE (Streak und Level als zweite Zeile auf dem Schild). Urteilsschild darunter, Numpad in Daumenreichweite; auf hohen Handys werden Zeilen und Tasten höher statt eine Lücke zu lassen.
- Ergebnis: Titelschild mit Urteil links und Modus rechts (kein Eyebrow), Score-Fenster, Kennzahlen als Zeilen (Schild 34 %), MISSED in roten Segmenten, sobald etwas verpasst ist. Profil: der Name ist der Titel („Profile“ nur für Screenreader). Zerstörende Aktionen („Give up“, „Delete account“) in `--miss-ink`.
- Duell: dieselben PROBLEM- und ANSWER-Zeilen wie die Runde, darüber YOU/VS/BOT-Fenster und die Zeitbalkenanzeige.
- Verlauf, Leaderboard, Duell: jede Zahl im Fenster, jeder Name auf einem Schild; beide Duell-Scores bernsteinfarben, die Namensschilder sagen, wer wer ist. Leaderboard: Platz-Fenster, Namensschild (eigene Zeile Bernstein), Ergebnis-Fenster mit Einheit.
- Share-Karte (`js/share-card.js`), Icons und OG-Bild (`tests/make-icons.js`) nutzen dieselben Tokens und Schriften. Marke: ein Siebensegment-„Q“ (beleuchtete 0 mit Schwanzsegment) in einem schwarzen Fenster.

## Layout und Bedienung

- Mobil zuerst, Inhalt höchstens 460 px breit, Safe Areas über `env()`.
- Touch-Ziele mindestens 44×44 px; Numpad nur bei grobem Zeiger, in der App immer (D-036).
- Kein horizontales Scrollen bei 320, 360, 390 und 768 px (Layout-Test). Die Wortmarke bleibt auf jeder Breite sichtbar (unter 340 px kleiner); angemeldet ist Sign out eine Symboltaste, damit sie Platz hat.
- Fokus über `UI.focusHeading`, inaktive Screens `inert`, Fokusring Bernstein.

## Abnahme

Screenshot-Set: `cd tests && node acceptance-shots.js` → `tests/screenshots/acceptance/` (390×844, 360×640); `VP=320x568` und `VP=1440x900` (Desktop, Maus) für die übrigen Größen. STOPP bis zur visuellen Freigabe durch den Owner (E8).
