// The multiplication engine (js/questions.js): invariants over every difficulty, the
// seeded daily set, scoring, answer parsing, and parity with the two copies that run
// outside the browser (server/duel.js and _gen_questions in supabase-security.sql).
const test   = require('node:test');
const assert = require('node:assert/strict');
const fs     = require('node:fs');
const path   = require('node:path');
const { loadModule } = require('./helpers');

const Q    = loadModule('questions.js', 'Questions');
const ROOT = path.resolve(__dirname, '..');
const SQL  = fs.readFileSync(path.join(ROOT, 'supabase-security.sql'), 'utf8');

// Values made in the vm sandbox have that realm's Array prototype; compare plain copies
const plain = x => JSON.parse(JSON.stringify(x));

const factors = p => {
    const m = /^(\d+) × (\d+)$/.exec(p.display);
    assert.ok(m, `display format: ${p.display}`);
    return [Number(m[1]), Number(m[2])];
};

// ── Invariants ────────────────────────────────────────────────────────────────

for (const [level, range] of Object.entries(Q.RANGES)) {
    test(`${level}: 20 000 problems stay in range, skip multiples of ${range.noMult}, answer = a × b`, () => {
        const rng = Q.mulberry32(Q.hashSeed(`invariants-${level}`));
        for (let i = 0; i < 20_000; i++) {
            const p = Q.generate(level, rng);
            const [a, b] = factors(p);
            for (const f of [a, b]) {
                assert.ok(f >= range.min && f <= range.max, `${f} outside ${range.min}–${range.max}`);
                assert.notEqual(f % range.noMult, 0, `${f} is a multiple of ${range.noMult}`);
            }
            assert.equal(p.answer, a * b);
            assert.ok(Number.isSafeInteger(p.answer) && p.answer > 0 && p.answer <= 2147483647);
        }
    });
}

test('easy and medium: every allowed factor actually occurs (no gaps in the draw)', () => {
    for (const level of ['easy', 'medium']) {
        const { min, max, noMult } = Q.RANGES[level];
        const seen = new Set();
        const rng  = Q.mulberry32(42);
        for (let i = 0; i < 20_000; i++) factors(Q.generate(level, rng)).forEach(f => seen.add(f));
        for (let n = min; n <= max; n++) {
            assert.equal(seen.has(n), n % noMult !== 0, `${level}: factor ${n}`);
        }
    }
});

test('hard: the extremes 101 and 2999 are reachable, 3000 never is', () => {
    const rng = Q.mulberry32(7);
    let lo = Infinity, hi = 0;
    for (let i = 0; i < 100_000; i++) for (const f of factors(Q.generate('hard', rng))) { lo = Math.min(lo, f); hi = Math.max(hi, f); }
    assert.equal(lo, 101);
    assert.equal(hi, 2999);
});

test('an unknown difficulty is an error, not a silent default', () => {
    assert.throws(() => Q.generate('extreme'), /Unknown difficulty/);
});

// ── Seeded daily set ──────────────────────────────────────────────────────────

test('practice daily: the same 20 problems for a date, every time (golden values from the previous daily.js)', () => {
    assert.deepEqual(plain(Q.practiceDailySet('2026-12-03').map(p => p.display)), [
        '43 × 49', '57 × 58', '790 × 237', '234 × 519', '46 × 28', '113 × 840', '42 × 44', '32 × 27', '79 × 61', '26 × 16',
        '94 × 65', '850 × 776', '93 × 66', '725 × 191', '98 × 66', '601 × 178', '29 × 49', '21 × 49', '55 × 59', '414 × 974']);
    assert.deepEqual(plain(Q.practiceDailySet('2027-01-01').map(p => p.display).slice(0, 5)),
        ['87 × 94', '18 × 27', '745 × 478', '29 × 28', '682 × 628']);
    assert.deepEqual(plain(Q.practiceDailySet('2026-12-03')), plain(Q.practiceDailySet('2026-12-03')));
});

test('practice daily: other dates give other sets', () => {
    const sets = new Set();
    for (let d = 1; d <= 28; d++) sets.add(Q.practiceDailySet(`2027-02-${String(d).padStart(2, '0')}`).map(p => p.display).join());
    assert.equal(sets.size, 28);
});

test('daily mix: 40 % easy, 40 % medium, 20 % three-digit (±1.5 points over 40 000 problems)', () => {
    const counts = { easy: 0, medium: 0, three: 0 };
    const rng = Q.mulberry32(99);
    const N = 40_000;
    for (const p of Q.mixedSet(N, rng)) {
        const [a, b] = factors(p);
        const band = x => x <= 49 ? 'easy' : x <= 99 ? 'medium' : 'three';
        assert.equal(band(a), band(b), `both factors from one band: ${p.display}`);
        if (band(a) === 'three') assert.ok(a <= 999 && b <= 999 && a % 100 && b % 100);
        counts[band(a)]++;
    }
    assert.ok(Math.abs(counts.easy / N - 0.4) < 0.015, `easy ${counts.easy / N}`);
    assert.ok(Math.abs(counts.medium / N - 0.4) < 0.015, `medium ${counts.medium / N}`);
    assert.ok(Math.abs(counts.three / N - 0.2) < 0.015, `three-digit ${counts.three / N}`);
});

// ── Scoring ───────────────────────────────────────────────────────────────────

test('points: 10 × (floor(streak / 3) + 1), streak counted after the answer', () => {
    assert.deepEqual([1, 2, 3, 4, 5, 6, 9, 30].map(Q.points), [10, 10, 20, 20, 20, 30, 40, 110]);
    assert.deepEqual([1, 2, 3, 6].map(Q.multiplier), [1, 1, 2, 3]);
});

// ── Answer parsing ────────────────────────────────────────────────────────────

test('parseAnswer: plain integers only; anything else is not graded', () => {
    const cases = {
        '12': 12, '012': 12, ' 12 ': 12, '0': 0, '-15': -15, '8994001': 8994001,
        '99999999999': 99999999999,   // too big to be right, but still graded (as wrong)
        '': null, '   ': null, '12a': null, 'abc': null, '1.5': null, '1,5': null, '1e3': null,
        '--3': null, '+3': null, '3-': null,
    };
    for (const [text, expected] of Object.entries(cases)) assert.equal(Q.parseAnswer(text), expected, JSON.stringify(text));
    assert.equal(Q.parseAnswer(null), null);
    assert.equal(Q.parseAnswer(undefined), null);
});

test('sanitizeInput: keeps digits and one leading minus', () => {
    const cases = { '12a3': '123', ' 4 5': '45', '-1-2': '-12', '1-2': '12', 'abc': '', '-': '-', '': '' };
    for (const [text, expected] of Object.entries(cases)) assert.equal(Q.sanitizeInput(text), expected, JSON.stringify(text));
});

// ── Parity with the copies outside the browser ───────────────────────────────

test('server/duel.js uses the same ranges and the same points', () => {
    const duel = require('../server/duel.js');
    for (const level of Object.keys(Q.RANGES)) {
        const { min, max, noMult } = duel.DIFFICULTY[level];
        assert.deepEqual({ min, max, noMult }, { ...Q.RANGES[level] }, level);
    }
    const room = { players: [{ qIdx: 0, streak: 0, correct: 0, wrong: 0, bestStreak: 0, score: 0 }],
                   questions: Array.from({ length: 9 }, () => ({ answer: 6 })) };
    const earned = Array.from({ length: 9 }, () => duel.processAnswer(room, 0, 6).pointsEarned);
    assert.deepEqual(earned, [1, 2, 3, 4, 5, 6, 7, 8, 9].map(Q.points));
});

test('SQL _gen_questions uses the same ranges, the same daily mix and the same points', () => {
    const fn = SQL.slice(SQL.indexOf('create or replace function _gen_questions'), SQL.indexOf('revoke execute on function _rand_factor'));
    const line = label => {
        const m = new RegExp(`p_difficulty = '${label}'\\s+then lo := (\\d+);\\s+hi := (\\d+);\\s+nm := (\\d+);`).exec(fn);
        assert.ok(m, `SQL range for ${label}`);
        return { min: Number(m[1]), max: Number(m[2]), noMult: Number(m[3]) };
    };
    for (const level of Object.keys(Q.RANGES)) assert.deepEqual(line(level), { ...Q.RANGES[level] }, level);

    const mixed = [...fn.matchAll(/roll < ([\d.]+) then lo := (\d+);\s+hi := (\d+);\s+nm := (\d+);|else\s+lo := (\d+); hi := (\d+); nm := (\d+);/g)];
    assert.equal(mixed.length, 3, 'three bands in the SQL daily mix');
    const bands = mixed.map(m => m[1]
        ? { upTo: Number(m[1]), min: Number(m[2]), max: Number(m[3]), noMult: Number(m[4]) }
        : { upTo: 1, min: Number(m[5]), max: Number(m[6]), noMult: Number(m[7]) });
    assert.deepEqual(bands, plain(Q.DAILY_MIX.map(b => ({ upTo: b.upTo, ...b.range }))));

    // Integer division in plpgsql: v_streak / 3 is floor for non-negative streaks
    assert.match(SQL, /v_score\s+:= v_score \+ 10 \* \(v_streak \/ 3 \+ 1\);/);
    assert.equal(Q.POINTS_BASE, 10);
    assert.equal(Q.STREAK_BONUS_EVERY, 3);
});

test('B-23 part 1: a signed-in classic game has more problems than submit_game accepts as plausible correct answers', () => {
    const count  = Number(/case when p_mode = 'sprint' then 10 else (\d+) end/.exec(SQL)[1]);
    const limits = /p_time_limit not in \(([\d, ]+)\)/.exec(SQL)[1].split(',').map(Number);
    const minSecLine = /min_sec := case s\.difficulty (.*) end;/.exec(SQL)[1];
    const minSec = Math.min(...[...minSecLine.matchAll(/(?:then|else) ([\d.]+)/g)].map(m => Number(m[1])));
    // submit_game rejects more correct answers than time_limit / min_sec as implausible
    assert.ok(count >= Math.max(...limits) / minSec, `${count} problems vs ${Math.max(...limits) / minSec} plausible answers`);
});
