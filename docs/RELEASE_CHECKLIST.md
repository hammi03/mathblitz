# QuantQuiz – Release-Checkliste 1.0 (iOS und Android)

Vier getrennte Reife-Stufen. Eine Stufe gilt erst als erreicht, wenn alle Punkte belegt sind. **NOT RUN** heißt: nicht ausgeführt; der Grund steht dabei.

## 1. Lokale technische Reife (Agent)

- [ ] Umfang U-01–U-16 aus `docs/PRODUCT_SPEC.md` umgesetzt
- [ ] `cd tests && npm run check` grün (Ausgabe in `docs/HANDOFF.md`)
- [ ] Keine offenen Critical/High-Befunde in `docs/audits/`
- [ ] Mathe-Engine: Invarianten- und Paritätstests grün
- [ ] Android-Debug-Build lokal gebaut; `npx cap sync` fehlerfrei (Sprint 5, Stand in `docs/HANDOFF.md`)
- [ ] App-Bundle ohne externe CDN-Skripte, ohne privilegierte Schlüssel (Suche nach `service_role`, `sb_secret` und JWT-Rollen)
- [x] Visuelle Abnahme durch den Owner (E8, Design „Totem“, D-045)
- [ ] Unabhängiges Audit durch einen anderen Agenten ohne offene Muss-Befunde

## 2. Mobile Geräteabnahme (Owner und Agent)

- [ ] iOS-Build über den Cloud-Workflow (Codemagic, Free-Tier, nach Freigabe E5) und Installation via TestFlight auf dem iPhone des Owners
- [ ] Android: APK/AAB auf einem echten Gerät oder Emulator
- [ ] `docs/QA_CHECKLIST.md` B–E auf beiden Plattformen durchgespielt
- [ ] Offline-Start, Hintergrund/Vordergrund, Zurück-Taste, Share-Sheet, Haptik auf echter Hardware

## 3. Backend-Produktionsreife (Owner-Entscheidungen nötig)

- [ ] Supabase-Projekt aktiv; Strategie gegen die Free-Tier-Pause nach 7 Tagen Inaktivität geklärt (E7: Optionen Pro ~25 $/Monat, regelmäßiger Zugriff, Alternativen); **ohne zuverlässiges Backend keine Online-Funktionen in der Store-Version**
- [x] Migrationen aus `supabase/migrations/` geprüft und vom Owner freigegeben eingespielt (2026-12-03, D-025), in dieser Reihenfolge (jede ist wiederholt ausführbar, S-72):
  1. `20261203100000_daily_questions_for_guests.sql` (Gast-Daily, E6)
  2. `20261203100100_delete_account.sql` (Kontolöschung, B-10)
  3. `20261203100200_username_filter.sql` (Namensfilter, B-22)
  Danach Advisors erneut (✔ kein ERROR). Die Web-Version mit den neuen Funktionen kommt mit dem Release; die jetzige Produktion ist mit den Migrationen verträglich.
- [x] Advisors (Security) ohne ERROR (2026-12-03, nach den Migrationen)
- [x] Eigenes SMTP für Auth-Mails eingerichtet (D-028–D-030; Bestätigungsmail live getestet, Posteingang). Noch offen: Reset-Mail live testen nach dem Release-Deploy. Ursprüngliche Schritte: Schritte: Domain kaufen (Owner) → Resend-Domain anlegen, Region EU (Owner) → DNS-Einträge und DMARC bei Vercel (Agent) → Verify in Resend → SMTP in Supabase (Host `smtp.resend.com`, Port 465, Benutzer `resend`, Passwort = API-Key, Absender `noreply@<domain>`) (Owner) → Test-Registrierung
- [x] (laut Owner, 2026-12-03) Auth-Redirect-URLs: Site-URL `https://www.getquantquiz.com`, Redirects `https://www.getquantquiz.com/` und `https://quantquiz.vercel.app/` (der Reset-Link nutzt `location.origin + '/'`)
- [x] App-Link `de.aziz.quantquiz://auth` unter Authentication → URL Configuration → Redirect URLs ergänzt (D-050; 2026-12-06 auf Owner-Anweisung vom Agenten im Dashboard eingetragen, danach 4 Einträge: vercel.app/**, localhost:3000, www.getquantquiz.com, App-Link). Echte Reset-Mail in der App: NOT RUN.
- [x] (laut Owner, 2026-12-03) Auth-Einstellung „Minimum password length“ auf 8 (Client verlangt 8, D-023); E-Mail-Bestätigung an
- [ ] Auth-Konfiguration ist per MCP nicht lesbar: SMTP, Redirects und Passwortregeln hat der Agent **nicht** geprüft (NOT RUN)
- [ ] „Leaked password protection“ geprüft (Plan-Abhängigkeit beachten)
- [ ] Kontolöschung end-to-end gegen echte Instanz getestet: Datenbankteil ✔ (Live-Probe T30–T33); über die echte App mit echtem Konto NOT RUN (braucht SMTP)
- [ ] Backup-/Wiederherstellungs-Strategie dokumentiert (Free-Tier: keine automatischen Backups)
- [ ] Moderation: Gemeldeten Namen umbenennen (SQL-Editor, als Owner):
  `update profiles set username = 'player_' || substr(replace(id::text, '-', ''), 1, 8) where lower(username) = lower('<name>');`
- [x] Free-Tier-Pause (E7): Option (b) Keep-alive umgesetzt (D-026). Die Optionen waren: (a) Pro ~25 $/Monat, keine Pause; (b) Free mit regelmäßigem Zugriff (z. B. geplanter, lesender Aufruf; hält das Projekt aktiv, Supabase-Bedingungen beachten); (c) Free ohne Maßnahme: nach 7 Tagen ohne Zugriff fallen Konten, Leaderboards und gewertete Runden aus, Gastmodus und Practice daily laufen weiter (die App bleibt durch die Timeouts bedienbar)

## 4. App-Store-Reife (Owner)

**Beide Stores**
- [x] Bundle-ID/Package-Name `de.aziz.quantquiz` (D-046)
- [ ] Marke „QuantQuiz“ geprüft (DPMA/EUIPO; im App Store ist der Name vergeben → Store-Name `QuantQuiz: Mental Math`)
- [ ] Datenschutzerklärung für die App unter öffentlicher URL (Supabase als Auftragsverarbeiter, keine Analytics in der App, Kontolöschung beschrieben)
- [ ] Support-URL/Kontakt, Impressum
- [ ] App-Icons, Screenshots (iPhone 6,9"/6,5", ggf. iPad; Android Phone), Kurz- und Langbeschreibung (Englisch)
- [ ] Kontolöschung in der App auffindbar (Apple 5.1.1(v)); für Google zusätzlich ein Lösch-Weg im Web
- [ ] Meldeweg und Filter für Benutzernamen (UGC, Apple 1.2)
- [ ] Keine Monetarisierung, keine Tracking-SDKs (E10)

**Apple App Store**
- [x] Apple-Developer-Konto aktiv (vorhanden); App ID `de.aziz.quantquiz` (keine zusätzlichen Capabilities; Associated Domains erst mit Universal Links, D-050) und App in App Store Connect angelegt (laut Owner erledigt, 2026-12-06)
- [ ] App-Privacy-Angaben (Daten: E-Mail, Benutzername, Spielergebnisse, an das Konto gebunden, kein Tracking)
- [x] Privacy-Manifest `mobile/ios/App/App/PrivacyInfo.xcprivacy`: kein Tracking; UserDefaults CA92.1 (Preferences), File Timestamp C617.1 (Filesystem). Offen für WP6.4: `NSPrivacyCollectedDataTypes` ist noch leer; mit den App-Privacy-Angaben (E-Mail, Benutzername, Spielergebnisse) abgleichen (Review C6)
- [ ] Altersfreigabe-Fragebogen; Export-Compliance: `ITSAppUsesNonExemptEncryption = false` steht im Info.plist (D-051)
- [ ] Review-Notizen: Demo-Konto oder Gastmodus-Hinweis; native Funktionen erklären (Regel 4.2)
- [ ] Codemagic: Repo `hammi03/mathblitz` verbinden (nach freigegebenem Push), Workflow „iOS TestFlight“ von Hand starten; Integration `pxlprayer_asc` wird mitbenutzt (D-052)
- [ ] TestFlight-Build durch den Owner abgenommen

**Google Play**
- [ ] Play-Console-Konto (einmalig 25 $, Kostenfreigabe nötig)
- [ ] Bei privatem Entwicklerkonto: geschlossener Test mit mindestens 12 Testern über 14 Tage vor der Produktion
- [ ] Data-Safety-Formular, Content-Rating, Zielgruppe (nicht „für Kinder“)
- [ ] Ziel-API-Level gemäß aktueller Play-Vorgaben
- [ ] Signierschlüssel nur in Codemagic (`quantquiz_keystore` unter Code signing identities) bzw. lokal sicher, nie im Repo; Play App Signing aktiv
