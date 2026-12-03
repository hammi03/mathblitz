/**
 * daily.js — Daily challenge date helpers.
 * Signed-in players get their questions from the server (start_daily) so nobody
 * sees them in advance. Guests get a set generated here from the UTC date: the
 * same for every guest on a day, kept only in this browser.
 * The daily resets at 00:00 UTC for everyone.
 */
const Daily = (() => {

    const QUESTION_COUNT = Questions.DAILY_COUNT;
    const GUEST_KEY      = 'quantquiz_guest_daily';

    function getTodayISO() {
        return new Date().toISOString().split('T')[0];   // UTC, e.g. "2026-02-25"
    }

    function getDateLabel() {
        return new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    }

    function isoDaysBefore(iso, days) {
        const d = new Date(iso + 'T00:00:00Z');
        d.setUTCDate(d.getUTCDate() - days);
        return d.toISOString().split('T')[0];
    }

    // ── Guest questions: deterministic per date (js/questions.js) ────────────

    function guestQuestions(iso = getTodayISO()) {
        return Questions.practiceDailySet(iso);
    }

    // ── Guest progress: { attempt, last, streak } (UTC dates) ─────────────────
    // attempt: day today's daily was started (one try per day, used up on start)
    // last:    last day that counted for the streak (at least one answer given)

    function readGuest() {
        try { return JSON.parse(localStorage.getItem(GUEST_KEY) || '{}'); } catch { return {}; }
    }

    function guestDone() {
        const g = readGuest();
        return g.attempt === getTodayISO() || g.last === getTodayISO();
    }

    function guestStreak() {
        const g = readGuest();
        const today = getTodayISO();
        return g.last === today || g.last === isoDaysBefore(today, 1) ? (g.streak ?? 0) : 0;
    }

    function writeGuest(g) {
        try { localStorage.setItem(GUEST_KEY, JSON.stringify(g)); } catch { /* private mode */ }
    }

    // Starting uses up today's attempt, like the server-side daily
    function markGuestStarted() {
        writeGuest({ ...readGuest(), attempt: getTodayISO() });
    }

    // A finished daily with at least one answer extends the streak; returns it
    function recordGuestDaily() {
        const today = getTodayISO();
        const g = readGuest();
        if (g.last !== today) {
            g.streak = g.last === isoDaysBefore(today, 1) ? (g.streak ?? 0) + 1 : 1;
            g.last   = today;
            writeGuest(g);
        }
        return g.streak;
    }

    return { QUESTION_COUNT, getTodayISO, getDateLabel, guestQuestions, guestDone, guestStreak, markGuestStarted, recordGuestDaily };
})();
