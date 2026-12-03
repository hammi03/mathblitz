// Local SQL tests (PGlite): the database as it is live today (supabase-*.sql) plus the
// migrations in supabase/migrations/. Not a test of the live Supabase project; see
// sql-helpers.js for what this does and does not prove.
const test   = require('node:test');
const assert = require('node:assert/strict');
const fs     = require('node:fs');
const path   = require('node:path');
const { freshDb, errorOf, migrationFiles, MIGRATIONS_DIR } = require('./sql-helpers');

let d;
test.before(async () => { d = await freshDb(); });
test.after(async () => { await d?.close(); });

const product = q => q.a * q.b;
const call = (uid, fn) => d.as(uid, `select ${fn} as r`).then(rows => rows[0].r);

async function start(uid, mode = 'sprint', difficulty = 'easy', limit = 60) {
    return call(uid, `start_game('${mode}', '${difficulty}', ${limit})`);
}
async function submit(uid, sessionId, answers) {
    return d.as(uid, 'select submit_game($1, $2) as r', [sessionId, answers]).then(rows => rows[0].r);
}
// The server measures from started_at; tests move it back instead of waiting
const ageSession = (id, seconds) =>
    d.admin(`update game_sessions set started_at = now() - make_interval(secs => $2) where id = $1`, [id, seconds]);

// ── Access rights (S-01…S-05) ───────────────────────────────────────────────

test('S-01 a guest (anon) cannot start, submit or read sessions, and cannot write any table', async () => {
    for (const fn of [`start_game('sprint','easy',60)`, 'start_daily()',
                      `submit_game('00000000-0000-0000-0000-000000000000', '{}')`, 'submit_community_question(12, 13)']) {
        assert.match(await errorOf(d.as(null, `select ${fn}`)), /permission denied/, fn);
    }
    for (const table of ['game_sessions', 'daily_challenges']) {
        assert.match(await errorOf(d.as(null, `select * from ${table}`)), /permission denied/, table);
    }
    for (const sql of [
        `insert into scores (user_id, mode, difficulty, score) values (gen_random_uuid(), 'sprint', 'easy', 999)`,
        `insert into profiles (id, username) values (gen_random_uuid(), 'hacker')`,
        `insert into daily_scores (user_id, score) values (gen_random_uuid(), 999)`,
    ]) {
        assert.match(await errorOf(d.as(null, sql)), /row-level security|permission denied/, sql);
    }
    assert.match(await errorOf(d.as(null, 'select * from auth.users')), /permission denied/);
});

test('S-02 a signed-in player cannot write scores, XP, streaks or daily results directly', async () => {
    const uid = await d.signUp('direct_writer');
    assert.match(await errorOf(d.as(uid,
        `insert into scores (user_id, mode, difficulty, score) values ($1, 'sprint', 'easy', 999)`, [uid])), /row-level security/);
    assert.match(await errorOf(d.as(uid,
        `insert into daily_scores (user_id, score) values ($1, 999)`, [uid])), /row-level security/);
    // No update policy: the update silently matches no row
    await d.as(uid, 'update profiles set total_xp = 999999, current_streak = 99 where id = $1', [uid]);
    await d.as(uid, `update scores set score = 999999 where user_id = $1`, [uid]);
    const [p] = await d.admin('select total_xp, current_streak from profiles where id = $1', [uid]);
    assert.deepEqual({ xp: Number(p.total_xp), streak: p.current_streak }, { xp: 0, streak: 0 });
});

test('S-03 one player cannot touch another player\'s profile, session or results', async () => {
    const a = await d.signUp('owner_a');
    const b = await d.signUp('intruder_b');
    await d.as(b, 'update profiles set username = $2 where id = $1', [a, 'renamed_by_b']);
    await d.as(b, 'delete from profiles where id = $1', [a]);
    assert.equal((await d.admin('select username from profiles where id = $1', [a]))[0].username, 'owner_a');
    const s = await start(a);
    assert.match(await errorOf(submit(b, s.session_id, s.questions.map(product))), /invalid_session/);
});

test('S-04 the internal helpers (question generator) are not callable through the API', async () => {
    const uid = await d.signUp('helper_caller');
    for (const fn of [`_gen_questions('easy', 5)`, '_rand_factor(1, 9, 10)']) {
        assert.match(await errorOf(d.as(uid, `select ${fn}`)), /permission denied/, fn);
        assert.match(await errorOf(d.as(null, `select ${fn}`)), /permission denied/, fn);
    }
});

test('S-05 leaderboard and public profile fields are readable by guests', async () => {
    const rows = await d.as(null, `select * from get_leaderboard('classic', 'easy', 60, 10)`);
    assert.ok(Array.isArray(rows));
    await d.as(null, 'select username, total_xp from profiles limit 1');
});

// ── Scoring and manipulation (S-10…S-19) ────────────────────────────────────

test('S-10 the score is recomputed from the answers; XP and day streak follow', async () => {
    const uid = await d.signUp('scorer');
    const s = await start(uid, 'sprint', 'easy');
    assert.equal(s.questions.length, 10);
    await ageSession(s.session_id, 30);
    const answers = s.questions.map(product);
    answers[3] = -1;                                          // one wrong: streaks 3 + 6
    const r = await submit(uid, s.session_id, answers);
    // streak 1..3 = 10+10+20, wrong, streak 1..6 = 10+10+20+20+20+30
    assert.deepEqual({ ok: r.ok, score: r.score, correct: r.correct, wrong: r.wrong, best: r.best_streak },
                     { ok: true, score: 150, correct: 9, wrong: 1, best: 6 });
    assert.equal(Number(r.total_xp), 150);
    assert.equal(r.current_streak, 1);
    const [row] = await d.admin('select score, elapsed_seconds from scores where user_id = $1', [uid]);
    assert.equal(row.score, 150);
    assert.ok(row.elapsed_seconds >= 30);
});

test('S-11 the same session cannot be submitted twice (no double score, no double XP)', async () => {
    const uid = await d.signUp('double_submit');
    const s = await start(uid);
    await ageSession(s.session_id, 30);
    assert.equal((await submit(uid, s.session_id, s.questions.map(product))).ok, true);
    assert.match(await errorOf(submit(uid, s.session_id, s.questions.map(product))), /invalid_session/);
    const [p] = await d.admin('select total_xp from profiles where id = $1', [uid]);
    assert.equal(Number(p.total_xp), 10 + 10 + 20 + 20 + 20 + 30 + 30 + 30 + 40 + 40);
    assert.equal((await d.admin('select count(*)::int n from scores where user_id = $1', [uid]))[0].n, 1);
});

test('S-12 a rejected submit still closes the session: no second try with better data', async () => {
    const uid = await d.signUp('retry_cheat');
    const s = await start(uid);
    const r = await submit(uid, s.session_id, s.questions.map(product));   // 10 correct in ~0 s
    assert.deepEqual(r, { ok: false, reason: 'implausible_speed' });
    await ageSession(s.session_id, 30);
    assert.match(await errorOf(submit(uid, s.session_id, s.questions.map(product))), /invalid_session/);
});

test('S-13 classic: the server time decides (too early, too late, implausibly many correct)', async () => {
    const uid = await d.signUp('classic_timer');
    const cases = [[10, 'finished_too_early'], [75, 'session_expired']];
    for (const [age, reason] of cases) {
        const s = await start(uid, 'classic', 'easy', 60);
        await ageSession(s.session_id, age);
        assert.equal((await submit(uid, s.session_id, [s.questions.map(product)[0]])).reason, reason, `${age}s`);
    }
    const s = await start(uid, 'classic', 'easy', 60);
    await ageSession(s.session_id, 60);
    const tooMany = s.questions.slice(0, 61).map(product);  // 61 correct in 60 s: > 1 per second
    assert.equal((await submit(uid, s.session_id, tooMany)).reason, 'implausible_speed');
    const s2 = await start(uid, 'classic', 'easy', 60);
    await ageSession(s2.session_id, 60);
    assert.equal((await submit(uid, s2.session_id, s2.questions.slice(0, 40).map(product))).ok, true);
});

test('S-14 sprint and daily must be complete; more answers than problems are rejected (B-23)', async () => {
    const uid = await d.signUp('incomplete');
    let s = await start(uid);
    await ageSession(s.session_id, 30);
    assert.equal((await submit(uid, s.session_id, s.questions.slice(0, 9).map(product))).reason, 'incomplete');
    s = await start(uid, 'classic', 'easy', 90);
    await ageSession(s.session_id, 90);
    const answers = Array(151).fill(1);
    assert.equal((await submit(uid, s.session_id, answers)).reason, 'too_many_answers');
});

test('S-15 an abandoned round: starting a new one discards it, the old session cannot be submitted', async () => {
    const uid = await d.signUp('abandoner');
    const first = await start(uid);
    const second = await start(uid);
    await ageSession(second.session_id, 30);
    assert.match(await errorOf(submit(uid, first.session_id, first.questions.map(product))), /invalid_session/);
    assert.equal((await submit(uid, second.session_id, second.questions.map(product))).ok, true);
});

test('S-16 invalid start parameters are refused', async () => {
    const uid = await d.signUp('bad_params');
    for (const fn of [`start_game('zen','easy',60)`, `start_game('sprint','mixed',60)`, `start_game('classic','easy',45)`]) {
        assert.match(await errorOf(d.as(uid, `select ${fn}`)), /invalid_/, fn);
    }
});

test('S-17 sprint leaderboard: only 10/10 runs count, fastest first, one row per player', async () => {
    const fast = await d.signUp('lb_fast');
    const slow = await d.signUp('lb_slow');
    const wrong = await d.signUp('lb_wrong');
    for (const [uid, age, miss] of [[fast, 15, false], [slow, 25, false], [wrong, 16, true], [fast, 40, false]]) {
        const s = await start(uid, 'sprint', 'medium');
        await ageSession(s.session_id, age);
        const answers = s.questions.map(product);
        if (miss) answers[0] = -1;
        assert.equal((await submit(uid, s.session_id, answers)).ok, true);
    }
    const rows = await d.as(null, `select username, elapsed_seconds from get_leaderboard('sprint', 'medium', 60, 25)`);
    assert.deepEqual(rows.map(r => r.username), ['lb_fast', 'lb_slow']);
});

// ── Daily (S-20…S-24) ───────────────────────────────────────────────────────

test('S-20 daily: the same 20 problems for everyone today, one attempt per player', async () => {
    const a = await d.signUp('daily_a');
    const b = await d.signUp('daily_b');
    const da = await call(a, 'start_daily()');
    const db = await call(b, 'start_daily()');
    assert.equal(da.questions.length, 20);
    assert.deepEqual(da.questions, db.questions);
    assert.match(await errorOf(call(a, 'start_daily()')), /daily_already_played/);
});

test('S-21 daily: giving up uses the attempt; the abandoned session cannot open a second one', async () => {
    const uid = await d.signUp('daily_quitter');
    await call(uid, 'start_daily()');
    assert.match(await errorOf(call(uid, 'start_daily()')), /daily_already_played/);
    const [row] = await d.admin('select completed_at from daily_scores where user_id = $1', [uid]);
    assert.equal(row.completed_at, null, 'started, never completed');
});

test('S-22 daily across 00:00 UTC: the day is fixed at the start, the submit completes exactly that attempt', async () => {
    // now() cannot be moved inside Postgres. The midnight case rests on two properties,
    // checked here: start_daily stores the UTC day and the session start from the same
    // now(), and submit_game completes the attempt of the session's start day. A row of
    // another day (the next one) stays untouched.
    const uid = await d.signUp('midnight');
    const s = await call(uid, 'start_daily()');
    const [same] = await d.admin(`select ds.date = (gs.started_at at time zone 'utc')::date as same,
                                         ds.date = (now() at time zone 'utc')::date as utc_today
                                    from daily_scores ds join game_sessions gs on gs.user_id = ds.user_id and gs.mode = 'daily'
                                   where ds.user_id = $1`, [uid]);
    assert.deepEqual(same, { same: true, utc_today: true });
    await d.admin(`insert into daily_scores (user_id, date) values ($1, (now() at time zone 'utc')::date + 1)`, [uid]);
    await ageSession(s.session_id, 60);
    assert.equal((await submit(uid, s.session_id, s.questions.map(product))).ok, true);
    const rows = await d.admin(`select date - (now() at time zone 'utc')::date as offset, completed_at is not null as done
                                  from daily_scores where user_id = $1 order by date`, [uid]);
    assert.deepEqual(rows, [{ offset: 0, done: true }, { offset: 1, done: false }]);
});

test('S-23 day streak in UTC days: same day stays, next day +1, a gap starts over', async () => {
    const uid = await d.signUp('streaker');
    const play = async () => {
        const s = await start(uid);
        await ageSession(s.session_id, 30);
        return (await submit(uid, s.session_id, s.questions.map(product))).current_streak;
    };
    assert.equal(await play(), 1);
    assert.equal(await play(), 1, 'second round the same UTC day');
    await d.admin(`update profiles set last_played_date = (now() at time zone 'utc')::date - 1, current_streak = 4 where id = $1`, [uid]);
    assert.equal(await play(), 5, 'yesterday → +1');
    await d.admin(`update profiles set last_played_date = (now() at time zone 'utc')::date - 2, current_streak = 5 where id = $1`, [uid]);
    assert.equal(await play(), 1, 'a day missed');
    const [p] = await d.admin('select longest_streak from profiles where id = $1', [uid]);
    assert.equal(p.longest_streak, 5);
});

// ── Usernames (S-30…) ───────────────────────────────────────────────────────

test('S-30 usernames: format enforced, taken names (any case) fall back to player_xxxxxxxx', async () => {
    const taken = await d.signUp('TakenName');
    const clash = await d.signUp('takenname');
    const html  = await d.signUp('<b>x</b>');
    const rows = await d.admin('select id, username from profiles where id = any($1)', [[taken, clash, html]]);
    const name = id => rows.find(r => r.id === id).username;
    assert.equal(name(taken), 'TakenName');
    assert.match(name(clash), /^player_[0-9a-f]{8}$/);
    assert.match(name(html), /^player_[0-9a-f]{8}$/);
    assert.equal((await d.as(null, `select username_available('TAKENNAME') as r`))[0].r, false);
});

test('S-31 community problems: only from Silver II (2500 XP) and only numbers 2-999', async () => {
    const uid = await d.signUp('community_newbie');
    assert.match(await errorOf(d.as(uid, 'select submit_community_question(12, 13)')), /2500 XP/);
    await d.admin('update profiles set total_xp = 2500 where id = $1', [uid]);
    assert.match(await errorOf(d.as(uid, 'select submit_community_question(1, 13)')), /between 2 and 999/);
    await d.as(uid, 'select submit_community_question(12, 13)');
    assert.equal((await d.as(null, 'select count(*)::int n from community_questions'))[0].n, 0, 'not approved: invisible');
});

// ── Migration: the same daily for guests (E6, WP3.1/WP2.4) ──────────────────

test('S-40 guests read today\'s daily via get_daily_questions: the same 20 problems start_daily hands out', async () => {
    const guestFirst = await call(null, 'get_daily_questions()');
    assert.equal(guestFirst.questions.length, 20);
    assert.equal(guestFirst.date, (await d.admin(`select (now() at time zone 'utc')::date::text as t`))[0].t);
    const uid = await d.signUp('daily_vs_guest');
    const ranked = await call(uid, 'start_daily()');
    assert.deepEqual(ranked.questions, guestFirst.questions);
    assert.deepEqual((await call(null, 'get_daily_questions()')).questions, guestFirst.questions, 'stable for the day');
});

test('S-41 get_daily_questions uses up no attempt and opens nothing else to guests', async () => {
    const uid = await d.signUp('peeker');
    await call(uid, 'get_daily_questions()');
    assert.equal((await d.admin('select count(*)::int n from daily_scores where user_id = $1', [uid]))[0].n, 0);
    await call(uid, 'start_daily()');                                   // the attempt is still there
    assert.match(await errorOf(d.as(null, 'select * from daily_challenges')), /permission denied/);
    assert.match(await errorOf(d.as(null, `select _gen_questions('mixed', 20)`)), /permission denied/);
});

// ── Migration: account deletion (WP3.3, B-10) ───────────────────────────────

async function footprint(uid) {
    const [r] = await d.admin(`select
        (select count(*)::int from auth.users       where id = $1)      users,
        (select count(*)::int from auth.identities  where user_id = $1) identities,
        (select count(*)::int from profiles         where id = $1)      profiles,
        (select count(*)::int from scores           where user_id = $1) scores,
        (select count(*)::int from daily_scores     where user_id = $1) dailies,
        (select count(*)::int from game_sessions    where user_id = $1) sessions,
        (select count(*)::int from community_questions where submitted_by = $1) problems`, [uid]);
    return r;
}

async function playEverything(uid) {
    const s = await start(uid);
    await ageSession(s.session_id, 30);
    await submit(uid, s.session_id, s.questions.map(product));
    await start(uid, 'classic', 'easy', 60);                            // left open
    await call(uid, 'start_daily()');
    await d.admin('update profiles set total_xp = 3000 where id = $1', [uid]);
    await d.as(uid, 'select submit_community_question(21, 34)');
}

test('S-50 delete_account removes the caller completely and nobody else', async () => {
    const gone = await d.signUp('leaving_user');
    const stays = await d.signUp('staying_user');
    await playEverything(gone);
    await playEverything(stays);
    const before = await footprint(stays);
    assert.deepEqual(await footprint(gone), { users: 1, identities: 1, profiles: 1, scores: 1, dailies: 1, sessions: 3, problems: 1 });

    await d.as(gone, 'select delete_account()');

    assert.deepEqual(await footprint(gone), { users: 0, identities: 0, profiles: 0, scores: 0, dailies: 0, sessions: 0, problems: 0 });
    assert.deepEqual(await footprint(stays), before, 'the other account is untouched');
    // A submitted problem stays (it has no personal data) but loses the link to the account
    assert.equal((await d.admin(`select count(*)::int n from community_questions where question_text = '21 × 34' and submitted_by is null`))[0].n, 1);
    assert.equal((await d.as(null, `select username_available('leaving_user') as r`))[0].r, true, 'the name is free again');
});

test('S-51 delete_account: guests cannot call it, and it only ever deletes the caller', async () => {
    assert.match(await errorOf(d.as(null, 'select delete_account()')), /permission denied/);
    const [fn] = await d.admin(`select pronargs from pg_proc where proname = 'delete_account'`);
    assert.equal(fn.pronargs, 0, 'no parameter: there is no way to name another account');
});

test('S-52 a deleted player\'s open session token can do nothing afterwards', async () => {
    const uid = await d.signUp('ghost_token');
    const s = await start(uid);
    await d.as(uid, 'select delete_account()');
    assert.match(await errorOf(submit(uid, s.session_id, s.questions.map(product))), /invalid_session/);
    assert.match(await errorOf(call(uid, 'start_daily()')), /violates foreign key constraint/);
});

// ── Migration: username filter (WP3.5, B-22) ────────────────────────────────

test('S-60 sign-up with an offensive or official-looking name gets the neutral player_ name', async () => {
    for (const wanted of ['fuck_you', 'Admin_Team', 'n1gg4']) {
        const uid = await d.signUp(wanted);
        const [p] = await d.admin('select username from profiles where id = $1', [uid]);
        assert.match(p.username, /^player_[0-9a-f]{8}$/, wanted);
    }
    const ok = await d.signUp('grapefruit');
    assert.equal((await d.admin('select username from profiles where id = $1', [ok]))[0].username, 'grapefruit');
});

test('S-61 username_available says no for blocked names; the filter itself is not callable through the API', async () => {
    assert.equal((await d.as(null, `select username_available('QuantQuizOfficial') as r`))[0].r, false);
    assert.equal((await d.as(null, `select username_available('fresh_name_1') as r`))[0].r, true);
    assert.match(await errorOf(d.as(null, `select _username_blocked('x')`)), /permission denied/);
});

// ── Inventory: who may do what (anon rights, WP3.2) ─────────────────────────
// A new function or policy that opens something more makes these fail on purpose.

async function executable(role) {
    return (await d.admin(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and has_function_privilege($1, p.oid, 'execute') order by 1`, [role])).map(r => r.proname);
}

test('S-70 the API roles can call exactly these functions', async () => {
    assert.deepEqual(await executable('anon'), ['get_daily_questions', 'get_leaderboard', 'username_available']);
    assert.deepEqual(await executable('authenticated'), ['delete_account', 'get_daily_questions', 'get_leaderboard',
        'start_daily', 'start_game', 'submit_community_question', 'submit_game', 'username_available']);
});

test('S-71 every table has RLS, every policy only reads, every security definer function pins its search_path', async () => {
    const noRls = await d.admin(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
    assert.deepEqual(noRls, []);
    const writing = await d.admin(`select tablename, policyname, cmd from pg_policies where schemaname = 'public' and cmd <> 'SELECT'`);
    assert.deepEqual(writing, []);
    const unpinned = await d.admin(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.prosecdef
          and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`);
    assert.deepEqual(unpinned, []);
    assert.deepEqual(await d.admin(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r' and c.relname in ('game_sessions', 'daily_challenges')
          and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('authenticated', c.oid, 'select'))`), [],
        'sessions and daily sets are never readable directly');
});

test('S-72 the migrations can run a second time without error and change nothing', async () => {
    const db2 = await freshDb();
    try {
        // Function bodies, settings and grants; policies; table grants and RLS
        const state = async () => ({
            functions: await db2.admin(`select p.proname, md5(p.prosrc) src, p.prosecdef, p.proconfig::text cfg, p.proacl::text acl
                from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' order by 1, 2`),
            policies: await db2.admin(`select tablename, policyname, cmd, roles::text, qual, with_check
                from pg_policies where schemaname = 'public' order by 1, 2`),
            tables: await db2.admin(`select c.relname, c.relacl::text acl, c.relrowsecurity
                from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' order by 1`),
        });
        const before = await state();
        for (const f of migrationFiles()) await db2.db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, f), 'utf8'));
        assert.deepEqual(await state(), before);
    } finally { await db2.close(); }
});
