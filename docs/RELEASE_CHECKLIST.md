# QuantQuiz – Release-Checkliste 1.0 (iOS und Android)

Vier getrennte Reife-Stufen. Eine Stufe gilt erst als erreicht, wenn alle Punkte belegt sind. **NOT RUN** heißt: nicht ausgeführt; der Grund steht dabei.

## 1. Lokale technische Reife (Agent)

- [ ] Umfang U-01–U-16 aus `docs/PRODUCT_SPEC.md` umgesetzt
- [ ] `cd tests && npm run check` grün (Ausgabe in `docs/HANDOFF.md`)
- [ ] Keine offenen Critical/High-Befunde in `docs/audits/`
- [ ] Mathe-Engine: Invarianten- und Paritätstests grün
- [ ] Android-Debug-Build lokal gebaut; `npx cap sync` fehlerfrei
- [ ] App-Bundle ohne externe CDN-Skripte, ohne privilegierte Schlüssel (Suche nach `service_role`, `sb_secret` und JWT-Rollen)
- [ ] Visuelle Abnahme Arcade Night durch den Owner (E8)
- [ ] Unabhängiges Audit durch einen anderen Agenten ohne offene Muss-Befunde

## 2. Mobile Geräteabnahme (Owner und Agent)

- [ ] iOS-Build über den Cloud-Workflow (Codemagic, Free-Tier, nach Freigabe E5) und Installation via TestFlight auf dem iPhone des Owners
- [ ] Android: APK/AAB auf einem echten Gerät oder Emulator
- [ ] `docs/QA_CHECKLIST.md` B–E auf beiden Plattformen durchgespielt
- [ ] Offline-Start, Hintergrund/Vordergrund, Zurück-Taste, Share-Sheet, Haptik auf echter Hardware

## 3. Backend-Produktionsreife (Owner-Entscheidungen nötig)

- [ ] Supabase-Projekt aktiv; Strategie gegen die Free-Tier-Pause nach 7 Tagen Inaktivität geklärt (E7: Optionen Pro ~25 $/Monat, regelmäßiger Zugriff, Alternativen); **ohne zuverlässiges Backend keine Online-Funktionen in der Store-Version**
- [ ] Migrationen aus `supabase/migrations/` geprüft und vom Owner freigegeben eingespielt
- [ ] Advisors (Security/Performance) ohne ERROR
- [ ] Eigenes SMTP für Auth-Mails eingerichtet (Supabase-Standard-SMTP stellt nur an Team-Adressen zu; kostenlose Optionen bewerten)
- [ ] Auth-Redirect-URLs: Web-Origin(s) und App-Deep-Link eingetragen
- [ ] „Leaked password protection“ geprüft (Plan-Abhängigkeit beachten)
- [ ] Kontolöschung end-to-end gegen echte Instanz getestet (Testkonto, danach gelöscht)
- [ ] Backup-/Wiederherstellungs-Strategie dokumentiert (Free-Tier: keine automatischen Backups)

## 4. App-Store-Reife (Owner)

**Beide Stores**
- [ ] Bundle-ID/Package-Name festgelegt (E9) und Marke „QuantQuiz“ geprüft
- [ ] Datenschutzerklärung für die App unter öffentlicher URL (Supabase als Auftragsverarbeiter, keine Analytics in der App, Kontolöschung beschrieben)
- [ ] Support-URL/Kontakt, Impressum
- [ ] App-Icons, Screenshots (iPhone 6,9"/6,5", ggf. iPad; Android Phone), Kurz- und Langbeschreibung (Englisch)
- [ ] Kontolöschung in der App auffindbar (Apple 5.1.1(v)); für Google zusätzlich ein Lösch-Weg im Web
- [ ] Meldeweg und Filter für Benutzernamen (UGC, Apple 1.2)
- [ ] Keine Monetarisierung, keine Tracking-SDKs (E10)

**Apple App Store**
- [ ] Apple-Developer-Konto aktiv (vorhanden), App in App Store Connect angelegt
- [ ] App-Privacy-Angaben (Daten: E-Mail, Benutzername, Spielergebnisse, an das Konto gebunden, kein Tracking)
- [ ] Privacy-Manifest (`PrivacyInfo.xcprivacy`) inklusive Required-Reason-APIs der Capacitor-Plugins
- [ ] Altersfreigabe-Fragebogen; Export-Compliance (nur Standard-HTTPS)
- [ ] Review-Notizen: Demo-Konto oder Gastmodus-Hinweis; native Funktionen erklären (Regel 4.2)
- [ ] TestFlight-Build durch den Owner abgenommen

**Google Play**
- [ ] Play-Console-Konto (einmalig 25 $, Kostenfreigabe nötig)
- [ ] Bei privatem Entwicklerkonto: geschlossener Test mit mindestens 12 Testern über 14 Tage vor der Produktion
- [ ] Data-Safety-Formular, Content-Rating, Zielgruppe (nicht „für Kinder“)
- [ ] Ziel-API-Level gemäß aktueller Play-Vorgaben
- [ ] Signierschlüssel nur in Codemagic bzw. lokal sicher, nie im Repo; Play App Signing aktiv
