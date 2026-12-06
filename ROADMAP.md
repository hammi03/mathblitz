# QuantQuiz – Roadmap bis Version 1.0

Branch `release/1.0` · Budget 0 € · kein Push, kein Deploy, keine Store-Einreichung ohne Owner-Freigabe.
Befund-IDs (B-xx): `docs/audits/SPRINT_0_INVENTORY.md`. Entscheidungen (E-xx/D-xxx): `docs/DECISIONS.md`.
Jedes Arbeitspaket endet mit grünem `cd tests && npm run check` und einem lokalen Commit.

Status: ✅ erledigt · 🔄 in Arbeit · ⏳ offen · ⛔ blockiert (extern) · 🛑 Owner-Abnahme nötig

## Sprint 0 – Bestandsaufnahme, Dokumentation, Tooling ✅

| WP | Inhalt | AK | Status |
|---|---|---|---|
| WP0.1 | Branch `release/1.0`, PR #4 geprüft, untracked Dateien gesichert | `git cherry` leer; Notizen committet | ✅ `d9c229c` |
| WP0.2 | `npm test` repariert, ESLint (ganzes Repo), tsc-Check | `npm run check` Exit 0; Gegenprobe zeigt, dass Lint-Regeln greifen | ✅ `d201cdc` |
| WP0.3 | Dokumente: `AGENTS.md`, `MASTER_PROMPT.md`, `ROADMAP.md` und in `docs/`: PRODUCT_SPEC, ARCHITECTURE, DESIGN_SYSTEM, DECISIONS, HANDOFF, QA/RELEASE_CHECKLIST, audits | Ist-Stand belegt, keine Duplikate | ✅ |
| WP0.4 | `.vercelignore` für Repo-Interna (B-21) | Web-Dateien weiter ausgeliefert (manuelle Prüfung der Liste) | ✅ |

## Sprint 1 – Mathe-Engine ✅ (`1f200c6`, `423cdd0`)

Ziel: eine nachweislich korrekte, einheitliche Multiplikations-Engine und faire gewertete Sessions.

| WP | Inhalt | AK |
|---|---|---|
| WP1.1 | Gemeinsames Modul `js/questions.js` (Bereiche, Generator, Seed-RNG, Antwort-Parser); `game.js`, `daily.js` und `bot-duel.js` nutzen es; Kommentare korrigiert (B-01, B-05) | Keine eigene Generator-Kopie mehr im Client; `tests/game.test.js` grün; sw.js aktualisiert · ✅ `1f200c6` |
| WP1.2 | Paritätstest Client ↔ `server/duel.js` ↔ SQL `_gen_questions` (B-01) | Test schlägt fehl, wenn ein Bereich abweicht (per Mutationsprobe gezeigt) · ✅ `1f200c6` (3 Mutationen, alle erkannt) |
| WP1.3 | Antwort-Parser: nur Ziffern, leer → ignoriert, Überlauf → falsch | Unit-Tests für `"12"`, `"012"`, `" 12 "`, `"12a"`, `""`, `"99999999999"` · ✅ `1f200c6` |
| WP1.4 | Invarianten-Tests über alle Stufen (Bereich, Ausschluss, `answer === a*b`, safe integer, Daily deterministisch pro Datum, Verteilung mixed 40/40/20 in Toleranz); Punkte-Parität JS ↔ SQL-Formel; B-23 | ≥ 10 000 Aufgaben pro Stufe geprüft; feste Seeds, reproduzierbar · ✅ `1f200c6` (20 000 pro Stufe) |
| WP1.5 | Gewertete Sessions: keine Pause der Uhr, der Verlassen-Dialog sagt das; Training bleibt pausierbar (B-02, E12) | Regressionstest: gewertete Runde mit offenem Dialog → Uhr läuft weiter; Trainingsrunde → Uhr steht · ✅ `423cdd0` |

## Sprint 2 – Spielmodi und Lifecycle ✅ (`03125f6`–`cf58c9e`; WP2.4 mit WP3.1)

| WP | Inhalt | AK |
|---|---|---|
| WP2.1 | Lifecycle-Matrix-Tests pro Modus (Start, Antworten, Abbruch, Neustart, Ende, Ergebnis), robuste `localStorage`-Zugriffe (B-26) | Jeder 1.0-Modus besteht die Matrix; voller Speicher bricht kein Ergebnis · ✅ `1ebf9f5`, Matrix in `docs/QA_CHECKLIST.md` A.1 |
| WP2.2 | Zen: sichtbares „Finish“ (B-13) | Zen endet per Button mit Ergebnis · ✅ `f943cce` |
| WP2.3 | Trainingsrunden pausieren bei Tab-/App-Hintergrund (B-06) | Test mit `visibilitychange` · ✅ `a1a8b68` (Web; nativ in WP5.3) |
| WP2.4 | Daily nach E6: Gast lädt das Server-Set (öffentliche RPC aus WP3.1); offline als „Practice daily“ gekennzeichnet (B-03). Zusammen mit WP3.1 umgesetzt. | Kein Vergleich unterschiedlicher Sets im UI oder Share-Text · ✅ `1f6e693` (L-30–L-32) |
| WP2.5 | Community in der App ausblenden (Flag, E4) | Flag aus → kein Community-Einstieg; Web unverändert · ✅ `a0628bc` |
| WP2.6 | Kurze Regelzeile pro Modus | Regeln sichtbar vor dem Start · ✅ `cf58c9e` (3-2-1-Bildschirm, Bot-Duell) |

## Sprint 3 – Progression, Backend, Auth, Sicherheit ✅ (`7a98438`–`d8975c6`; Migrationen live erst nach Owner-Freigabe)

| WP | Inhalt | AK |
|---|---|---|
| WP3.1 | `supabase/migrations/` und PGlite-Testumgebung (lokales Postgres im Test); RPC `get_daily_questions` für Gäste | Migrationen laufen lokal fehlerfrei; RPC-Tests grün · ✅ `7a98438`, `1f6e693` (S-01–S-41) |
| WP3.2 | RLS/RPC-Review, Advisors und Anon-Proben gegen die Live-DB (nach Reaktivierung durch den Owner, nur lesend) (B-09) | Keine ERROR-Advisors, sonst NOT RUN mit Grund · ✅ Advisors live ohne ERROR; Rechte-Inventar `d8975c6` (S-70–S-72); Live-Schreibproben NOT RUN (keine Testkonten freigegeben) |
| WP3.3 | Kontolöschung: RPC `delete_account` (nur `auth.uid()`) und UI mit Bestätigung (B-10) | Löscht nur das eigene Konto samt Daten; Test mit zwei Nutzern · ✅ `29b6dab` (S-50–S-52, A-01–A-03) |
| WP3.4 | Streak-Zeitmodell UTC überall (B-04) | Tests über Tagesgrenzen und Zeitzonen · ✅ `5b746d9` (L-40, S-22, S-23) |
| WP3.5 | Username-Filter und Meldeweg (B-22) | Unit-Tests; Server lehnt gesperrte Namen ab · ✅ `e468cb6` (U-01–U-04, S-60, S-61, A-10, A-11) |
| WP3.6 | Wettbewerbsintegrität dokumentieren (B-12) | `docs/ARCHITECTURE.md` §4 aktuell · ✅ Docs-Commit |
| WP3.7 | Auth-Flows: Reset-Redirect, Checkliste SMTP/Redirect-URLs, Bewertung Backend-Verfügbarkeit und Kosten (E7) (B-11); Fehlerverhalten bei Netz- und Backend-Ausfall | Checkliste in `docs/RELEASE_CHECKLIST.md` · ✅ `3b1f9e8` (B-32–B-34; A-20–A-25, L-41–L-44); SMTP/Redirect/Plan beim Owner (B-11, B-09) |

## Sprint 4 – Arcade Night, UX, Barrierefreiheit ✅ technisch (`2d3e20d`–`801253d`) · abgelöst durch Sprint 4.1 (Arcade Night ersetzt durch „Totem“, D-037)

| WP | Inhalt | AK |
|---|---|---|
| WP4.1 | Feedback F-02: Combo-Fortschritt, höchstens 3 Score-Pops, Reduced-Motion-Test V-04 | AK-02.1–02.6 der Arcade-Spec · ✅ `2d3e20d`, `385b95e` (`feedback.test.js`) |
| WP4.2 | Share-Karte F-03 auf Tokens | AK-03.1–03.4 · ✅ `2fc159c` (`share-card.test.js`) |
| WP4.3 | Icons, OG-Bild F-06 | AK-06.1–06.3 · ✅ `290d362` (`icons.test.js`, Generator `make-icons.js`) |
| WP4.4 | `--shadow-pop` reparieren, Alias-Tokens abbauen (B-16, B-25) | Token-Test grün; Schatten sichtbar · ✅ `2d3e20d` |
| WP4.5 | Numpad-Qualität (u. a. Minus-Taste, B-27), Zahleneingabe in der App ohne OS-Tastatur | Touch-Ziele ≥ 44 px; kein Layout-Sprung · ✅ `1e1cd9b` (`numpad.test.js`) |
| WP4.6 | Screenshot-Set und **visuelle Owner-Abnahme (E8)** | Set: `tests/acceptance-shots.js` → `tests/screenshots/acceptance/`; Funde behoben `385b95e`, `b0232a2`, Review `801253d` · abgelöst: E8 gilt für Totem (Sprint 4.1) |

## Sprint 4.1 – Gestalterische Neuausrichtung „Totem“ ✅ abgeschlossen · visuelle Owner-Abnahme E8 erteilt 2026-12-06 (D-045)

| WP | Inhalt | AK |
|---|---|---|
| WP4.1.1 | Kritischer Design-Audit der bestehenden App | ✅ veröffentlicht (private Seite für den Owner) |
| WP4.1.2 | Drei grundverschiedene Richtungen als klickbare Prototypen (Menü, Runde mit Numpad, Ergebnis, Leaderboard) | ✅ A „Oche“, B „Finish“, C „Totem“; Owner wählt C (D-037) |
| WP4.1.3 | Totem in der ganzen App: alle Modi, Menüs, Dialoge, Auth, Verlauf, Leaderboard, Ergebnis, Duell, Share-Karte, Icons, OG-Bild; Design-System und Spec | ✅ `5014fbb` + Review-Fixes; 233/233 grün; Teständerungen begründet (D-037) |
| WP4.1.4 | Abschlussprüfung: Detektor, Finish-Review, Spec-Review, Screenshot-Set | ✅ `77ec9ac`, `c8ba3be`, `25b81a8` + Spec-Review-Fixes; 239/239 grün; Details in `docs/HANDOFF.md` |

## Sprint 5 – Capacitor und native Integration ✅ (lokal; iOS-Build und echte Geräte NOT RUN)

| WP | Inhalt | AK |
|---|---|---|
| WP5.1 ✅ `163acd9` | `mobile/` mit Capacitor-8-Projekt `de.aziz.quantquiz` (D-046, D-047), Kopierskript | `npx cap sync` fehlerfrei → ✅ (Windows-Pfade in `Package.swift` korrigiert `fix-spm-paths.js` nach jedem Sync) |
| WP5.2 ✅ `62879a6` | supabase-js lokal gebündelt, kein socket.io, kein Service Worker und kein Analytics in der App (B-18, B-19, B-24; D-048) | App lädt ohne Netz; keine externen Origins außer Supabase → ✅ Emulator im Flugmodus; Test `app.test.js` |
| WP5.3 ✅ `62879a6` | `js/platform.js`: Haptik, Share, Speicher, App-State-Pause, Zurück-Taste, StatusBar (B-06, B-17; D-049) | Unit-Tests für den Web-Fallback; Typecheck → ✅ Unit-Tests (Vibration, Teilen, Hintergrund, Links/Sicherung im Web) und Browser-Tests mit Fake-Brücke; Emulator mit der echten Brücke |
| WP5.4 ✅ `62879a6` | Deep Link `de.aziz.quantquiz://auth` für den Passwort-Reset (D-050) | Dokumentierter Ablauf; NOT RUN ohne Gerät → ✅ D-050, Tests mit Fake-Brücke, Emulator öffnet den Link; echte Reset-Mail NOT RUN (Redirect-URL beim Owner) |
| WP5.5 ✅ `163acd9` | Android-Debug-Build lokal (`npm run android:debug`) | APK baut → ✅, läuft auf dem Emulator (API 36) |
| WP5.6 ✅ `163acd9`, `d00aa1a` | `codemagic.yaml` für iOS und Android (vorbereitet, nicht angestoßen; D-052) | Workflow vollständig, Geheimnisse nur in Codemagic → ✅; Lauf NOT RUN |
| WP5.7 ✅ `163acd9` | App-Icons und Splash aus den Totem-Icons | alle Größen erzeugt → ✅; Startbildschirm auf dem Emulator geprüft |

## Sprint 6 – QA, Härtung, Release-Vorbereitung ⏳

| WP | Inhalt | AK |
|---|---|---|
| WP6.1 | QA-Checkliste ausführen (automatisch und manuell), Gerätematrix | Ergebnisse protokolliert |
| WP6.2 | Security-Review (Client-Bundle ohne Geheimnisse, RLS, RPC-Rechte) | keine Critical/High-Befunde |
| WP6.3 | Datenschutz/Impressum für die App (B-20) | Entwurf zur Prüfung durch den Owner |
| WP6.4 | Store-Texte, Privacy-Angaben (App Store, Play Data Safety) als Entwurf | vollständig |
| WP6.5 | Übergabe zum unabhängigen Audit durch einen anderen Agenten | `docs/audits/AUDIT_BRIEF.md` |

## Nach 1.0 (nicht im Umfang)
Online-Duelle (Härtung, Hosting, Datenschutz) · Community-Freigabeprozess · Monetarisierung (E10) · Math-RPG-Konzept · Push-Erinnerungen · Achievements.
