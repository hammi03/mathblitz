/**
 * questions.js — The multiplication engine: difficulty ranges, problem generator,
 * seeded random numbers, scoring and answer parsing. Pure logic: no DOM, no timers.
 *
 * Used by game.js, daily.js and bot-duel.js. Two copies live outside the browser and
 * must stay identical: server/duel.js (online duels) and _gen_questions in
 * supabase-security.sql (signed-in games). tests/questions.test.js fails if they drift.
 */
const Questions = (() => {

    // Both factors are drawn independently and uniformly from [min, max], skipping
    // multiples of noMult (×10 or ×100 would make the problem trivial).
    const RANGES = Object.freeze({
        easy:   Object.freeze({ min: 11,  max: 49,   noMult: 10  }),   // two digits
        medium: Object.freeze({ min: 51,  max: 99,   noMult: 10  }),   // upper two digits
        hard:   Object.freeze({ min: 101, max: 3000, noMult: 100 }),   // three and four digits
    });

    // Daily mix: 40 % easy, 40 % medium, 20 % three-digit (101–999)
    const DAILY_MIX = Object.freeze([
        Object.freeze({ upTo: 0.4, range: RANGES.easy }),
        Object.freeze({ upTo: 0.8, range: RANGES.medium }),
        Object.freeze({ upTo: 1,   range: Object.freeze({ min: 101, max: 999, noMult: 100 }) }),
    ]);

    const DAILY_COUNT        = 20;
    const POINTS_BASE        = 10;
    const STREAK_BONUS_EVERY = 3;
    const MAX_TRIES          = 100;   // redraws before a multiple is accepted (never reached in practice)

    // ── Random numbers ────────────────────────────────────────────────────────

    // Small, fast, seedable PRNG (mulberry32): same seed → same sequence everywhere
    function mulberry32(seed) {
        return function () {
            seed |= 0;
            seed = seed + 0x6D2B79F5 | 0;
            let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
    }

    // 32-bit string hash (Java-style), used to seed a day's problem set
    function hashSeed(text) {
        return [...text].reduce((acc, c) => (acc * 31 + c.charCodeAt(0)) | 0, 0) >>> 0;
    }

    // ── Problems ──────────────────────────────────────────────────────────────

    function factor(range, rng) {
        let n, tries = 0;
        do {
            n = range.min + Math.floor(rng() * (range.max - range.min + 1));
            tries++;
        } while (n % range.noMult === 0 && tries < MAX_TRIES);
        return n;
    }

    function problem(a, b) {
        return { display: `${a} × ${b}`, answer: a * b };
    }

    function generate(difficulty, rng = Math.random) {
        const range = RANGES[difficulty];
        if (!range) throw new Error(`Unknown difficulty: ${difficulty}`);
        const a = factor(range, rng);
        const b = factor(range, rng);
        return problem(a, b);
    }

    function generateSet(difficulty, count, rng = Math.random) {
        return Array.from({ length: count }, () => generate(difficulty, rng));
    }

    // Mixed set as used by the daily; order of draws (roll, a, b) is part of the contract
    function mixedSet(count, rng = Math.random) {
        const out = [];
        for (let i = 0; i < count; i++) {
            const roll  = rng();
            const range = DAILY_MIX.find(m => roll < m.upTo).range;
            const a = factor(range, rng);
            const b = factor(range, rng);
            out.push(problem(a, b));
        }
        return out;
    }

    // The deterministic set for a UTC date ("YYYY-MM-DD") when the server's set is not available
    function practiceDailySet(iso) {
        return mixedSet(DAILY_COUNT, mulberry32(hashSeed(`qq-guest-${iso}`)));
    }

    // ── Scoring ───────────────────────────────────────────────────────────────

    // Points for a correct answer, given the streak *after* that answer
    function multiplier(streak) { return Math.floor(streak / STREAK_BONUS_EVERY) + 1; }
    function points(streak)     { return POINTS_BASE * multiplier(streak); }

    // ── Answers ───────────────────────────────────────────────────────────────

    // Typed text → whole number, or null when there is nothing to grade (empty, or not a
    // plain integer such as "12abc"). A leading minus is accepted (the number pad has the
    // key) and simply grades as wrong, since every product here is positive.
    function parseAnswer(text) {
        const s = String(text ?? '').trim();
        if (!/^-?\d+$/.test(s)) return null;
        const n = Number(s);
        return Number.isSafeInteger(n) ? n : null;
    }

    // What an answer field may contain while typing: digits and one leading minus
    function sanitizeInput(text) {
        const s = String(text ?? '');
        const digits = s.replace(/[^0-9]/g, '');
        return s.trimStart().startsWith('-') ? '-' + digits : digits;
    }

    return {
        RANGES, DAILY_MIX, DAILY_COUNT, POINTS_BASE, STREAK_BONUS_EVERY,
        mulberry32, hashSeed, generate, generateSet, mixedSet, practiceDailySet,
        multiplier, points, parseAnswer, sanitizeInput,
    };
})();
