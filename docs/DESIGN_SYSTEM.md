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

Alias-Tokens (`--green`, `--red`, `--yellow`, …) existieren nur, weil JS sie per Inline-Style nutzt (`setSaveStatus`, `flashLevelUp`). Neuer Code nutzt die Rollen-Tokens. Die Aliase werden in Sprint 4 abgebaut.

## Typografie

- UI und Fließtext: **Atkinson Hyperlegible Next** (Lesbarkeit, variable Stärke 400–800).
- Zahlen und Titel: **Lilita One** (rund, kräftig, eine Stärke; `font-synthesis: none`, nie künstlich fett).
- Ziffern im Spiel mit `font-variant-numeric: tabular-nums`, damit beim Zählen nichts springt.
- Aufgabe `a × b` mit echtem Multiplikationszeichen (U+00D7), Zahlen ohne Tausenderpunkte.

## Form und Bewegung

- Radien: `--r-lg` 24 px (Karten, Modals), `--r-md` 18 px (Buttons, Kacheln), `--r-sm` 10 px (Pills, Inputs).
- Buttons haben einen festen Sockel (`box-shadow 0 6px 0`) und sinken beim Drücken (`translateY`).
- Federkurve `--spring` für Einblendungen, 120–400 ms. Länger dauern nur Konfetti und das Hochzählen des Scores.
- `prefers-reduced-motion: reduce` schaltet alle Animationen und Konfetti ab (V-04 kommt in Sprint 4).

## Feedback

- Richtig: kurzer Impuls auf Karte und Score, Score-Pop mit Combo-Faktor (höchstens 3 gleichzeitig), Ton, Haptik.
- Falsch: Shake der Eingabe, gut lesbare Auflösung „✗ Wrong, it's N“, Ton, Haptik. Die Bedeutung steckt nie nur in der Farbe.
- Combo: sichtbarer Fortschritt bis zum nächsten Multiplikator (je 3 Treffer, Sprint 4).
- Haptik nur über `Sound.vibrate`, das in der App auf die native Haptik geht (Sprint 5).

## Layout und Bedienung

- Mobil zuerst, Inhalt höchstens 460 px breit und zentriert, Safe Areas über `env()`.
- Touch-Ziele mindestens 44×44 px. Das Numpad liegt in Daumenreichweite und erscheint bei grobem Zeiger. In der App erscheint es immer, damit keine OS-Tastatur aufspringt (Sprint 4/5).
- Kein horizontales Scrollen bei 320, 360, 390 und 768 px Breite (Layout-Test).
- Fokus-Management über `UI.focusHeading`. Nicht aktive Screens sind `inert`. Dialoge folgen den ARIA-Mustern.

## Offene Punkte (Sprint 4, vor der Owner-Abnahme E8)

Combo-Fortschritt, Begrenzung der Score-Pops, Reduced-Motion-Test, Share-Karte auf Tokens (noch alte Hex-Palette), Icons/OG-Bild in Arcade-Farben, zirkuläres Token `--shadow-pop` (Schatten fehlt), Alias-Tokens abbauen, Qualität des Numpads. **Abnahme:** Screenshot-Set aller Hauptscreens (390×844 und 360×640) mit Prüfliste aus E8 → STOPP bis zur Freigabe durch den Owner.
