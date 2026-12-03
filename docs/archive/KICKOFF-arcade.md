Setze das Release aus SPEC.md um. Projektregeln und Befehle stehen in CLAUDE.md. Arbeite auf einem Feature-Branch `feat/arcade-design`.

Basis zuerst klären (SPEC A-08): Prüfe mit `git branch --show-current` und `git log --oneline main..HEAD`, auf welchem Stand das Repo steht. Liegt es auf einem ungemergten Feature-Branch (z. B. `feat/password-reset`), zweige nicht stillschweigend davon ab, sondern frag den Nutzer, ob erst gemergt werden soll. Halte die gewählte Basis im Abschlussbericht fest.

1. Lies SPEC.md und CLAUDE.md vollständig. Verschaffe dir dann einen eigenen Eindruck vom Bestand: `index.html`, `css/style.css` (Tokens im `:root`), `js/main.js` (Duell- und Share-Teil), `js/ui.js`, `js/share-card.js`, `js/bot-duel.js`, `sw.js`. Erstelle einen Plan in den Meilensteinen unten und ordne jeder Muss-Anforderung zu, wo und wie sie getestet wird. Lege den Plan vor und warte auf Freigabe.

2. **Meilenstein 1: Testnetz und Prüfung (F-05, F-04).**
   - Baue `tests/` auf (Unit mit `node:test` über `vm`, Playwright, lokaler Server, Supabase blockiert).
   - Schreibe die Tests V-01 bis V-03 gegen den **alten** Stand und führe sie aus. Jede Abweichung vom Soll in F-04 ist ein Fehler: halte ihn mit Beschreibung fest, schreibe den fehlschlagenden Regressionstest, behebe ihn, bis alles grün ist.
   - Lege dem Nutzer die Liste der gefundenen Fehler kurz vor, bevor du mit dem Design beginnst. Gibt es keine, sag das offen.

3. **Meilenstein 2: Design-System (F-01).** Neues Token-Set und Typografie im `:root`, dann Screen für Screen umsetzen: Menü, Spiel, Ergebnis, Duell (alle Phasen), Leaderboard, Verlauf, Modals und Dialoge, Toast, Impressum, Datenschutz. Nach jedem Screen Screenshot ansehen (bei 360×640 und 390×844) und Layout-Test laufen lassen. `sw.js` anpassen.

4. **Meilenstein 3: Feedback und Share-Karte (F-02, F-03).** Effekte, Combo-Anzeige, Ergebnis-Screen, Duell-Ergebnis; danach `js/share-card.js` auf Tokens umstellen und für alle Modi als PNG ansehen. Reduced-Motion-Test.

5. **Meilenstein 4: Soll-Teil F-06 (Icons, OG-Bild, Manifest-Farben)**, soweit Zeit und Qualität stimmen. Was nicht fertig wird, steht im Bericht als offen.

6. Nach jedem Meilenstein: `npm test` in `tests/`, App im Browser starten und die Flows A, B, C von Hand durchspielen. Behebe Fehler anhand der echten Ausgabe, bevor du weitermachst.

7. Wenn alles steht: Lass das Ergebnis vom Subagent `spec-reviewer` gegen SPEC.md prüfen. Behebe seine Befunde und lass erneut prüfen, bis keine Muss-Anforderung mehr fehlt.

8. Abschlussbericht: Startbefehl, Teststand, Status pro Anforderung (erfüllt / teilweise / offen), getroffene Annahmen, gefundene und behobene Fehler, bekannte Schwächen, Hinweise (z. B. A-05). Ein offen benannter Punkt ist besser als ein verdeckter.
