# QuantQuiz – Design-System „Arcade Night“

Stand 2026-12-03. **Die einzige Quelle der Werte ist der `:root`-Block in `css/style.css`.** Dieses Dokument erklärt Rollen und Regeln und wiederholt Werte nur zur Orientierung. Die Herleitung und Akzeptanzkriterien stehen in `docs/specs/ARCADE_DESIGN_SPEC.md` (F-01–F-06).

## Leitidee

Ein kleines Arcade-Spiel bei Nacht, kein Lerntool: dunkler Indigo-Grund, kräftige gesättigte Akzente, dicke runde Formen, taktile Buttons mit festem „Sockel“, federnde Bewegung, große Ziffern. **Frage und Eingabe haben immer den höchsten Kontrast und die größte Fläche.** Effekte spielen am Rand der Aufmerksamkeit und stören nie das Rechnen.

Bewusst vermieden: generische Dashboard-Karten, willkürliche Verläufe, Glow-Teppiche, Glassmorphism, Deko-Animationen im Eingabefluss.

## Farbrollen

| Token | Rolle | Regel |
|---|---|---|
| `--bg` `#15102E` | Seitengrund | – |
| `--surface` / `--surface-2` | Karten / erhöhte Flächen | Karten nur, wo sie gruppieren |
| `--inset` | Eingabefelder | dunkelste Fläche, maximaler Kontrast zur Ziffer |
| `--text` / `--muted` | Text / Zweittext | Zweittext ≥ 4,5:1 auf allen Flächen |
| `--hit` | richtig, primäre Aktion | Text darauf: `--bg` |
| `--miss` | falsch | nur für Fehler, nie dekorativ |
| `--spark` | Streak, Bonus, Zeit läuft ab | – |
| `--duel` | Gegner, Info | – |
| `--violet` | Ränge, sekundärer Akzent | – |
| abgeleitete `rgba()` | Linien, Glows, Scrims | im Kommentar dem Basis-Token zugeordnet |

Es gibt keine Alias-Tokens mehr (Sprint 4). JS setzt Farben nur über Rollen-Tokens (`var(--hit)`, `var(--miss)`, `var(--spark)`, `var(--duel)`); `tokens.test.js` prüft, dass jedes benutzte Token definiert ist und keines auf sich selbst verweist. Die Share-Karte liest Farben und Schriften zur Laufzeit aus `:root`.

## Typografie

- UI und Fließtext: **Atkinson Hyperlegible Next** (Lesbarkeit, variable Stärke 400–800).
- Zahlen und Titel: **Lilita One** (rund, kräftig, eine Stärke; `font-synthesis: none`, nie künstlich fett).
- Ziffern im Spiel mit `font-variant-numeric: tabular-nums`, damit beim Zählen nichts springt.
- Aufgabe `a × b` mit echtem Multiplikationszeichen (U+00D7), Zahlen ohne Tausenderpunkte.

## Form und Bewegung

- Radien: `--r-lg` 24 px (Karten, Modals), `--r-md` 18 px (Buttons, Kacheln), `--r-sm` 10 px (Pills, Inputs).
- Buttons haben einen festen Sockel (`box-shadow 0 6px 0`) und sinken beim Drücken (`translateY`).
- Federkurve `--spring` für Einblendungen, 120–400 ms. Länger dauern nur Konfetti und das Hochzählen des Scores.
- `prefers-reduced-motion: reduce` schaltet Animationen und Übergänge vollständig ab; Score-Pops und Konfetti entfallen (V-04, D-033).
- Hover-Effekte nur unter `@media (hover: hover)` (D-034).

## Feedback

- Richtig: Leuchtring um die Karte, Score-Pop mit Combo-Faktor an der oberen linken Kartenkante, Gegenstück zum Combo-Reiter (höchstens 3 gleichzeitig, verdeckt keine HUD-Zahl und keine Aufgabe), Ton, Haptik.
- Falsch: Shake der Eingabe, Auflösung „✗ Wrong, it's N (a × b)“ mit der Aufgabe, zu der sie gehört; die Zeile bleibt stehen, bis die nächste Antwort getippt wird (D-032). Ton, Haptik. Die Bedeutung steckt nie nur in der Farbe.
- Combo: Reiter an der Kartenkante mit Multiplikator und drei Punkten bis zur nächsten Stufe; ab ×2 in `--hit`.
- Laden: Wartet eine Runde auf ihre Aufgaben, zeigt die Karte „…“ und „Loading problems…“ (`aria-busy`).
- Haptik nur über `Sound.vibrate`, das in der App auf die native Haptik geht (Sprint 5).

## Layout und Bedienung

- Mobil zuerst, Inhalt höchstens 460 px breit und zentriert, Safe Areas über `env()`.
- Touch-Ziele mindestens 44×44 px. Das Numpad liegt in Daumenreichweite und erscheint bei grobem Zeiger. In der App erscheint es immer, damit keine OS-Tastatur aufspringt (Sprint 4/5).
- Kein horizontales Scrollen bei 320, 360, 390 und 768 px Breite (Layout-Test).
- Fokus-Management über `UI.focusHeading`. Nicht aktive Screens sind `inert`. Dialoge folgen den ARIA-Mustern.

## Offene Punkte (Sprint 4, vor der Owner-Abnahme E8)

Umgesetzt in Sprint 4 (`2d3e20d`–`b0232a2`). Numpad: Ziffern, „C“ (Clear), ⌫ und Enter, keine Minus-Taste (D-031). **Abnahme:** Screenshot-Set aller Hauptscreens (390×844 und 360×640), erzeugt mit `cd tests && node acceptance-shots.js` → `tests/screenshots/acceptance/`; STOPP bis zur Freigabe durch den Owner (E8).
