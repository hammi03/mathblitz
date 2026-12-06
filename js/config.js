// ── Supabase credentials ──────────────────────────────────────────────────────
const SUPABASE_URL = 'https://luigbtlwavsdlzdbtbot.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx1aWdidGx3YXZzZGx6ZGJ0Ym90Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE5NDQwMDksImV4cCI6MjA4NzUyMDAwOX0.mmJVwQ5CgdgU4f43rR0rQT0STRagXI341QrD0QgtLGE';

// ── Duel server ───────────────────────────────────────────────────────────────
const DUEL_SERVER_URL = 'https://mathblitz-production.up.railway.app';
// false = never contact the duel server; ⚔️ starts a duel against a bot in the browser.
// Set to true once the server (server/) is running again.
const DUELS_ONLINE = false;

// ── Reminders ─────────────────────────────────────────────────────────────────
// false = hide the 🔔 button. Turn on only once push reminders are really sent
// (push subscriptions stored + a scheduled sender); until then it would promise
// something that never arrives.
const PUSH_REMINDERS = false;

// ── App or website ────────────────────────────────────────────────────────────
// true inside the iOS/Android app: Capacitor injects window.Capacitor before the page's
// scripts run. The app has no service worker, no web analytics and no online duels.
const NATIVE_APP = !!(window.Capacitor?.isNativePlatform?.());

// Community problems are offered on the web only. The mobile app hides the mode until
// there is a pool of problems and a review process for them (owner decision E4).
const COMMUNITY_MODE = !NATIVE_APP;

// Where the password-reset email leads inside the app (custom URL scheme of the app,
// registered in the iOS and Android projects). Supabase only redirects there once it is
// in the project's Redirect URLs (Authentication → URL Configuration).
const APP_AUTH_LINK = 'de.aziz.quantquiz://auth';
