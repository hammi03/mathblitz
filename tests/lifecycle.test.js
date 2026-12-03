// WP2.1 lifecycle matrix: every 1.0 mode from start to result, leaving, playing again,
// background, full storage. Guests play locally; signed-in rounds run against a fake
// Supabase inside the test (helpers.signedIn), nothing leaves the machine.
// The matrix with the test for each cell is in docs/QA_CHECKLIST.md (section Lifecycle).
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { startServer, openApp, signedIn, fakeSupabase, failRpc, hangRpc, answer } = require('./helpers');

let server, browser;
test.before(async () => { server = await startServer(); browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); await server?.close(); });

const T0 = new Date('2026-11-20T12:00:00Z');
const PROBLEMS = n => Array.from({ length: n }, () => ({ a: 12, b: 13 }));
const RANKED_OK = { ok: true, score: 100, correct: 10, wrong: 0, best_streak: 10, elapsed: 21.5,
                    old_xp: 0, total_xp: 100, current_streak: 1, longest_streak: 1 };

// options: signed = signedIn() options (omit for a guest), backend = a guest with a reachable
// fake backend (fakeSupabase options), init = script before the app loads
async function open({ signed, backend, init, timezoneId, time = T0 } = {}) {
    const app = await openApp(browser, timezoneId ? { timezoneId } : {});
    if (signed) await signedIn(app, signed);
    if (backend) await fakeSupabase(app, backend);
    if (init) await app.page.addInitScript(init);
    await app.page.clock.install({ time });
    await app.page.goto(server.url + '/');
    await app.page.waitForSelector('#start-btn');
    if (signed) await app.page.waitForSelector('#user-loggedin:not(.hidden)');
    return app;
}

async function choose(page, mode, time) {
    await page.click('#options-toggle');
    await page.click(`.mode-btn[data-mode="${mode}"]`);
    if (time) await page.click(`[data-time="${time}"]`);
    await page.click('#options-toggle');
}

async function startRound(page, starter = '#start-btn') {
    await page.click(starter);
    await page.clock.runFor(3500);                                    // 3-2-1-GO
    await page.waitForFunction(() => /×/.test(document.getElementById('question-display').textContent));
}

// Console errors except failed resource loads (/_vercel/insights is missing locally)
const scriptErrors = log => log.errors.filter(e => !e.startsWith('Failed to load resource'));
const text     = (page, sel) => page.textContent(sel);
const history  = page => page.evaluate(() => JSON.parse(localStorage.getItem('quantquiz_history') || '[]'));
const snapshot = page => page.evaluate(() => {
    const s = Game.snapshot();
    return { mode: s.mode, ranked: s.ranked, running: Game.isRunning(), paused: Game.isPaused(),
             score: s.score, answers: s.answers.length, practiceSet: s.practiceSet };
});

async function leaveDialog(page) {
    await page.click('#quit-btn');
    await page.waitForSelector('#app-dialog.active');
    return text(page, '#app-dialog-body');
}

async function goBackground(page) {
    await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: true, configurable: true });
        Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
    });
}
async function comeBack(page) {
    await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: false, configurable: true });
        Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
    });
}

// ── Classic (practice) ──────────────────────────────────────────────────────

test('L-01 classic practice: answer, leave and keep playing, time runs out, result, play again starts fresh', async () => {
    const { page, context } = await open();
    await choose(page, 'classic', 30);
    await startRound(page);
    await answer(page);
    await answer(page, { wrong: true });
    assert.match(await leaveDialog(page), /The clock is paused/);
    await page.click('#app-dialog-primary');
    await page.clock.runFor(31_000);
    await page.waitForSelector('#screen-results.active');
    assert.equal(await text(page, '#res-time'), '30.00s');
    assert.equal((await history(page)).length, 1);

    await page.click('#play-again-btn');
    await page.clock.runFor(3500);
    assert.deepEqual(await snapshot(page), { mode: 'classic', ranked: false, running: true, paused: false, score: 0, answers: 0, practiceSet: false });
    assert.equal(await text(page, '#timer-display'), '30');
    assert.equal(await text(page, '#score-display'), '0');
    await page.clock.runFor(5000);
    assert.equal(await text(page, '#timer-display'), '25');
    await context.close();
});

test('L-02 classic practice: Give up ends the round without a result, best or history entry', async () => {
    const { page, context } = await open();
    await startRound(page);
    await answer(page);
    await leaveDialog(page);
    await page.click('#app-dialog-secondary');
    await page.waitForSelector('#screen-menu.active');
    assert.equal((await snapshot(page)).running, false);
    assert.equal((await history(page)).length, 0);
    assert.equal(await page.evaluate(() => localStorage.getItem('quantquiz_best_classic_easy_60s')), null);
    await page.clock.runFor(70_000);                                  // no stale timer finishes it later
    assert.equal(await page.isVisible('#screen-results.active'), false);
    await context.close();
});

// ── Sprint (practice) ───────────────────────────────────────────────────────

test('L-03 sprint practice: 10 answers end the round; the time is the time of the last answer', async () => {
    const { page, context } = await open();
    await choose(page, 'sprint');
    await startRound(page);
    for (let i = 0; i < 9; i++) await answer(page);
    const before = await page.evaluate(() => Game.elapsedSeconds());
    await page.fill('#answer-input', '1');
    await page.press('#answer-input', 'Enter');
    const atLast = await page.evaluate(() => Game.elapsedSeconds());
    await page.clock.runFor(1000);
    await page.waitForSelector('#screen-results.active');
    assert.ok(parseFloat(atLast) >= parseFloat(before));
    assert.equal(await text(page, '#res-time'), `${atLast}s`, 'B-30: the 400 ms feedback pause is not counted');
    assert.equal((await history(page))[0].elapsed, parseFloat(atLast));
    await page.click('#play-again-btn');
    await page.clock.runFor(3500);
    assert.equal(await text(page, '#score-display'), '0');
    assert.equal((await snapshot(page)).answers, 0);
    await context.close();
});

// ── Zen ─────────────────────────────────────────────────────────────────────

test('L-04 WP2.2 zen: Finish ends the session with a full result; Quit still leaves without one', async () => {
    const { page, context } = await open();
    assert.equal(await page.isVisible('#finish-btn'), false, 'no Finish button before a zen round');
    await choose(page, 'zen');
    await startRound(page);
    assert.equal(await page.isVisible('#finish-btn'), true);
    await answer(page);
    await answer(page);
    await answer(page, { wrong: true });
    await page.clock.runFor(4000);
    await page.click('#finish-btn');
    await page.waitForSelector('#screen-results.active');
    assert.equal(await text(page, '#results-sub'), 'Zen session');
    await page.clock.runFor(1500);                                    // count-up animation
    assert.equal(await text(page, '#res-correct'), '2/3');
    assert.equal(await text(page, '#res-hero'), '20');
    assert.equal(await page.isVisible('#share-btn'), true);
    assert.equal(await page.isVisible('#play-again-btn'), true);
    const [entry] = await history(page);
    assert.equal(entry.mode, 'zen');
    assert.equal(entry.correct, 2);

    await page.click('#play-again-btn');                              // a new zen session
    await page.clock.runFor(3500);
    assert.equal(await page.isVisible('#finish-btn'), true);
    assert.match(await leaveDialog(page), /without a result/);
    await page.click('#app-dialog-secondary');
    await page.waitForSelector('#screen-menu.active');
    assert.equal((await history(page)).length, 1, 'Quit does not add a result');
    await context.close();
});

test('L-05 zen: Finish without an answer shows that the session did not count; Finish is hidden in other modes', async () => {
    const { page, context } = await open();
    await choose(page, 'zen');
    await startRound(page);
    await page.click('#finish-btn');
    await page.waitForSelector('#screen-results.active');
    assert.match(await text(page, '#screen-results .today-strip'), /No answers, so it didn't count/);
    await page.click('#menu-btn');
    await choose(page, 'classic');
    await startRound(page);
    assert.equal(await page.isVisible('#finish-btn'), false);
    await context.close();
});

// ── Daily (guest practice set) ──────────────────────────────────────────────

test('L-06 daily as a guest: 20 answers, result without Play again, the attempt is used up', async () => {
    const { page, context } = await open();
    await startRound(page, '#daily-mode-btn');
    for (let i = 0; i < 20; i++) await answer(page);
    await page.waitForSelector('#screen-results.active');
    assert.equal(await page.isVisible('#play-again-btn'), false);
    await page.click('#menu-btn');
    assert.equal(await page.isVisible('#daily-done-badge'), true);
    await page.click('#daily-mode-btn');
    await page.clock.runFor(3500);
    assert.equal(await page.isVisible('#screen-menu.active'), true, 'no second attempt today');
    await context.close();
});

test('L-07 daily as a guest: giving up uses the attempt; the dialog says so', async () => {
    const { page, context } = await open();
    await startRound(page, '#daily-mode-btn');
    await answer(page);
    assert.match(await leaveDialog(page), /Today's attempt will be used up\. .*The clock is paused/);
    await page.click('#app-dialog-secondary');
    await page.waitForSelector('#screen-menu.active');
    assert.equal(await page.isVisible('#daily-done-badge'), true);
    await context.close();
});

// Captures what the share button hands to the share sheet (text only)
const CAPTURE_SHARE = () => {
    navigator.canShare = () => false;
    navigator.share = async d => { window.__shared = d.text; };
};

test('L-30 E6 daily as a guest online: the same server set as signed-in players, labelled Daily', async () => {
    const { page, context, log } = await open({ init: CAPTURE_SHARE, backend: { rpc: {
        get_daily_questions: () => ({ date: '2026-11-20', questions: PROBLEMS(20) }),
    } } });
    await startRound(page, '#daily-mode-btn');
    assert.equal(await text(page, '#question-display'), '12 × 13', 'the server set, not the local one');
    for (let i = 0; i < 20; i++) await answer(page);
    await page.waitForSelector('#screen-results.active');
    assert.equal(await text(page, '#results-sub'), 'Daily challenge');
    await page.click('#share-btn');
    assert.match(await page.evaluate(() => window.__shared), /^QuantQuiz Daily Nov 20 · 20\/20/);
    assert.deepEqual(log.rpc.map(c => c.name), ['get_daily_questions'], 'nothing is submitted for a guest');
    await context.close();
});

test('L-31 E6 daily as a guest without the server: a practice set, labelled Practice daily everywhere', async () => {
    const { page, context } = await open({ init: CAPTURE_SHARE });   // *.supabase.co blocked
    await startRound(page, '#daily-mode-btn');
    for (let i = 0; i < 20; i++) await answer(page);
    await page.waitForSelector('#screen-results.active');
    assert.equal(await text(page, '#results-sub'), 'Practice daily');
    await page.click('#share-btn');
    assert.match(await page.evaluate(() => window.__shared), /^QuantQuiz Practice daily Nov 20 · /);
    await context.close();
});

test('L-32 E6 a guest whose server does not answer gets the practice set after a short wait', async () => {
    const { page, context } = await open({ backend: { rpc: { get_daily_questions: hangRpc } } });
    await page.click('#daily-mode-btn');
    await page.clock.runFor(3500);
    await page.clock.runFor(8000);
    await page.waitForFunction(() => /×/.test(document.getElementById('question-display').textContent));
    assert.equal((await snapshot(page)).practiceSet, true);
    await context.close();
});

// ── One day for everything: UTC (WP3.4, B-04) ──

test('L-40 WP3.4 daily goal and play streak follow the UTC day, like the daily and the account streak', async () => {
    // 04:30 UTC on Nov 21 is still 20:30 on Nov 20 in Los Angeles and 05:30 on Nov 21 in Berlin
    const earlier = { last: '2026-11-21', streak: 4, rounds: 2 };   // played earlier today (UTC)
    for (const timezoneId of ['America/Los_Angeles', 'Europe/Berlin', 'Pacific/Auckland']) {
        const { page, context } = await open({ timezoneId, time: '2026-11-21T04:30:00Z' });
        await page.evaluate(p => { localStorage.setItem('quantquiz_progress', JSON.stringify(p)); }, earlier);
        await page.reload();
        await page.waitForSelector('#start-btn');
        assert.equal(await text(page, '#screen-menu .today-text'), "1 more round to today's goal", timezoneId);
        assert.match(await text(page, '#screen-menu .today-streak'), /4/, timezoneId);

        await choose(page, 'sprint');
        await startRound(page);
        for (let i = 0; i < 10; i++) await answer(page);
        await page.waitForSelector('#screen-results.active');
        const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('quantquiz_progress')));
        assert.deepEqual(stored, { last: '2026-11-21', streak: 4, rounds: 3 }, timezoneId);
        await context.close();
    }
});

// ── Ranked rounds (signed in, fake backend) ─────────────────────────────────

test('L-08 ranked sprint: the leave dialog does not stop the clock; one submit with all 10 answers', async () => {
    const { page, context, log } = await open({ signed: { rpc: {
        start_game: () => ({ session_id: 's-sprint', questions: PROBLEMS(10) }),
        submit_game: () => RANKED_OK,
    } } });
    await choose(page, 'sprint');
    await startRound(page);
    assert.equal((await snapshot(page)).ranked, true);
    await answer(page);
    assert.match(await leaveDialog(page), /Ranked round: the clock keeps running/);
    const before = parseFloat(await page.evaluate(() => Game.elapsedSeconds()));
    await page.clock.runFor(10_000);
    await page.click('#app-dialog-primary');
    assert.ok(parseFloat(await page.evaluate(() => Game.elapsedSeconds())) >= before + 10, 'dialog time counts');
    for (let i = 0; i < 9; i++) await answer(page);
    await page.waitForSelector('#screen-results.active');
    await page.waitForFunction(() => /saved/.test(document.getElementById('save-status').textContent));
    assert.deepEqual(log.rpc.map(c => c.name), ['start_game', 'submit_game']);
    assert.equal(log.rpc[1].body.p_answers.length, 10);
    assert.equal(await text(page, '#res-time'), '21.5s', 'the server time is shown');
    await context.close();
});

test('L-09 ranked daily: start_daily on start, dialog warns and keeps the clock running, Give up submits nothing', async () => {
    const { page, context, log } = await open({ signed: { rpc: {
        start_daily: () => ({ session_id: 's-daily', questions: PROBLEMS(20) }),
        submit_game: () => RANKED_OK,
    } } });
    await startRound(page, '#daily-mode-btn');
    assert.equal((await snapshot(page)).ranked, true);
    await answer(page);
    assert.match(await leaveDialog(page), /Today's attempt will be used up\. .*Ranked round: the clock keeps running/);
    await page.clock.runFor(5000);
    assert.equal((await snapshot(page)).paused, false);
    await page.click('#app-dialog-secondary');
    await page.waitForSelector('#screen-menu.active');
    assert.deepEqual(log.rpc.map(c => c.name), ['start_daily']);
    assert.equal(await page.isVisible('#daily-done-badge'), true);
    await context.close();
});

test('L-10 ranked daily: 20 answers, one submit, saved', async () => {
    const { page, context, log } = await open({ signed: { rpc: {
        start_daily: () => ({ session_id: 's-daily', questions: PROBLEMS(20) }),
        submit_game: () => ({ ...RANKED_OK, correct: 20 }),
    } } });
    await startRound(page, '#daily-mode-btn');
    for (let i = 0; i < 20; i++) await answer(page);
    await page.waitForSelector('#screen-results.active');
    await page.waitForFunction(() => /Daily score saved/.test(document.getElementById('save-status').textContent));
    assert.deepEqual(log.rpc.map(c => c.name), ['start_daily', 'submit_game']);
    assert.equal(log.rpc[1].body.p_answers.length, 20);
    await context.close();
});

test('L-11 ranked classic: Give up submits nothing', async () => {
    const { page, context, log } = await open({ signed: { rpc: {
        start_game: () => ({ session_id: 's-classic', questions: PROBLEMS(150) }),
    } } });
    await startRound(page);
    await answer(page);
    await leaveDialog(page);
    await page.click('#app-dialog-secondary');
    await page.waitForSelector('#screen-menu.active');
    await page.clock.runFor(70_000);
    assert.deepEqual(log.rpc.map(c => c.name), ['start_game']);
    await context.close();
});

test('L-12 signed in but the server cannot start a session: the round is practice (pausable), the result says not saved', async () => {
    const { page, context, log } = await open({ signed: { rpc: { start_game: () => failRpc(503) } } });
    await choose(page, 'classic', 30);
    await startRound(page);
    assert.equal((await snapshot(page)).ranked, false);
    assert.match(await leaveDialog(page), /The clock is paused/);
    await page.click('#app-dialog-primary');
    await answer(page);
    await page.clock.runFor(31_000);
    await page.waitForSelector('#screen-results.active');
    assert.equal(await text(page, '#save-status'), 'Offline: score not saved.');
    assert.deepEqual(log.rpc.map(c => c.name), ['start_game']);
    await context.close();
});

// No answer at all (dead connection, a server that is waking up): the app stops waiting (WP3.7)
test('L-41 WP3.7 start_game gets no answer: after a short wait the round is practice, the result says not saved', async () => {
    const { page, context } = await open({ signed: { rpc: { start_game: hangRpc } } });
    await choose(page, 'classic', 30);
    await page.click('#start-btn');
    await page.clock.runFor(3500);
    await page.clock.runFor(8500);
    await page.waitForFunction(() => /×/.test(document.getElementById('question-display').textContent));
    assert.equal((await snapshot(page)).ranked, false);
    await answer(page);
    await page.clock.runFor(31_000);
    await page.waitForSelector('#screen-results.active');
    assert.equal(await text(page, '#save-status'), 'Offline: score not saved.');
    await context.close();
});

test('L-42 WP3.7 submit_game gets no answer: the result says the save could not be confirmed', async () => {
    const { page, context } = await open({ signed: { rpc: {
        start_game: () => ({ session_id: 's', questions: PROBLEMS(10) }),
        submit_game: hangRpc,
    } } });
    await choose(page, 'sprint');
    await startRound(page);
    for (let i = 0; i < 10; i++) await answer(page);
    await page.waitForSelector('#screen-results.active');
    await page.clock.runFor(8500);
    await page.waitForFunction(() => !/Saving/.test(document.getElementById('save-status').textContent));
    assert.equal(await text(page, '#save-status'), "No answer from the server: the score may not have been saved.");
    await context.close();
});

test('L-43 WP3.7 start_daily gets no answer: back to the menu with a message', async () => {
    const { page, context } = await open({ signed: { rpc: { start_daily: hangRpc } } });
    await page.click('#daily-mode-btn');
    await page.clock.runFor(3500);
    await page.clock.runFor(8500);
    await page.waitForSelector('#screen-menu.active');
    await page.waitForSelector('#toast.show');
    assert.match(await text(page, '#toast'), /Could not start the daily challenge/);
    await context.close();
});

test('L-44 WP3.7 a leaderboard without an answer stops loading and says so', async () => {
    const { page, context } = await open({ signed: { rpc: { get_leaderboard: hangRpc } } });
    await page.click('#leaderboard-btn');
    await page.clock.runFor(8500);
    await page.waitForFunction(() => /Could not load/.test(document.getElementById('lb-list').textContent));
    await context.close();
});

test('L-13 ranked submit rejected: the result stays on screen with the reason', async () => {
    const { page, context } = await open({ signed: { rpc: {
        start_game: () => ({ session_id: 's', questions: PROBLEMS(10) }),
        submit_game: () => ({ ok: false, reason: 'implausible_speed' }),
    } } });
    await choose(page, 'sprint');
    await startRound(page);
    for (let i = 0; i < 10; i++) await answer(page);
    await page.waitForSelector('#screen-results.active');
    await page.waitForFunction(() => /humanly possible/.test(document.getElementById('save-status').textContent));
    await context.close();
});

// ── Background (WP2.3) ──────────────────────────────────────────────────────

test('L-14 WP2.3 practice round in the background: paused behind the leave dialog, nothing lost', async () => {
    const { page, context } = await open();
    await choose(page, 'classic', 30);
    await startRound(page);
    await page.clock.runFor(5000);
    await goBackground(page);
    await page.clock.runFor(60_000);
    await comeBack(page);
    assert.equal(await page.isVisible('#app-dialog.active'), true);
    assert.equal((await snapshot(page)).paused, true);
    await page.click('#app-dialog-primary');
    await page.clock.runFor(1000);
    assert.equal(await text(page, '#timer-display'), '24');
    await context.close();
});

test('L-15 WP2.3 ranked round in the background: the clock keeps running, one submit when it ends', async () => {
    const { page, context, log } = await open({ signed: { rpc: {
        start_game: () => ({ session_id: 's', questions: PROBLEMS(150) }),
        submit_game: () => RANKED_OK,
    } } });
    await choose(page, 'classic', 30);
    await startRound(page);
    await answer(page);
    await goBackground(page);
    assert.equal(await page.isVisible('#app-dialog.active'), false, 'no pause dialog for a ranked round');
    await page.clock.runFor(31_000);
    await comeBack(page);
    await page.waitForSelector('#screen-results.active');
    await page.waitForFunction(() => /saved/.test(document.getElementById('save-status').textContent));
    assert.deepEqual(log.rpc.map(c => c.name), ['start_game', 'submit_game']);
    await context.close();
});

test('L-16 WP2.3 bot duel in the background: paused behind the give-up dialog', async () => {
    const { page, context } = await open();
    await page.click('#duel-btn');
    for (let i = 0; i < 100 && !(await page.isVisible('#duel-active')); i++) await page.clock.runFor(100);
    await page.clock.runFor(2000);
    const before = await text(page, '#duel-timer');
    await goBackground(page);
    await page.clock.runFor(20_000);
    await comeBack(page);
    assert.equal(await page.isVisible('#app-dialog.active'), true);
    assert.equal(await text(page, '#duel-timer'), before);
    await context.close();
});

test('L-17 WP2.3 sent to the background during the 3-2-1: the practice round starts paused', async () => {
    const { page, context } = await open();
    await choose(page, 'classic', 30);
    await page.click('#start-btn');
    await page.clock.runFor(500);
    await goBackground(page);
    await page.clock.runFor(20_000);
    await comeBack(page);
    assert.equal(await page.isVisible('#app-dialog.active'), true);
    assert.equal((await snapshot(page)).paused, true);
    await page.click('#app-dialog-primary');
    assert.equal(await text(page, '#timer-display'), '30');
    await context.close();
});

test('L-25 WP2.3 sprint, zen and daily practice in the background: each pauses behind its leave dialog', async () => {
    for (const mode of ['sprint', 'zen', 'daily']) {
        const { page, context } = await open();
        if (mode === 'daily') await startRound(page, '#daily-mode-btn');
        else { await choose(page, mode); await startRound(page); }
        await answer(page);
        await goBackground(page);
        const before = await page.evaluate(() => Game.elapsedSeconds());
        await page.clock.runFor(30_000);
        await comeBack(page);
        assert.equal(await page.isVisible('#app-dialog.active'), true, mode);
        assert.equal((await snapshot(page)).paused, true, mode);
        assert.equal(await page.evaluate(() => Game.elapsedSeconds()), before, `${mode}: no time passed`);
        await context.close();
    }
});

test('L-26 WP2.3 ranked sprint and daily in the background: no dialog, the time keeps counting', async () => {
    for (const mode of ['sprint', 'daily']) {
        const { page, context } = await open({ signed: { rpc: {
            start_game:  () => ({ session_id: 's', questions: PROBLEMS(10) }),
            start_daily: () => ({ session_id: 'd', questions: PROBLEMS(20) }),
        } } });
        if (mode === 'daily') await startRound(page, '#daily-mode-btn');
        else { await choose(page, mode); await startRound(page); }
        assert.equal((await snapshot(page)).ranked, true, mode);
        await goBackground(page);
        const before = parseFloat(await page.evaluate(() => Game.elapsedSeconds()));
        await page.clock.runFor(30_000);
        await comeBack(page);
        assert.equal(await page.isVisible('#app-dialog.active'), false, mode);
        assert.ok(parseFloat(await page.evaluate(() => Game.elapsedSeconds())) >= before + 30, `${mode}: time ran on`);
        await context.close();
    }
});

// ── Storage (B-26) ──────────────────────────────────────────────────────────

test('L-18 B-26 storage full: the round still ends with its result', async () => {
    const { page, context, log } = await open({ init: () => {
        Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
    } });
    await choose(page, 'sprint');
    await startRound(page);
    for (let i = 0; i < 10; i++) await answer(page);
    await page.waitForSelector('#screen-results.active', { timeout: 3000 });
    assert.deepEqual(scriptErrors(log), []);
    await context.close();
});

test('L-19 B-26 broken data in storage: result and history still open', async () => {
    const { page, context, log } = await open({ init: () => {
        localStorage.setItem('quantquiz_history', '{broken');
        localStorage.setItem('quantquiz_best_sprint_easy', 'NaN');
    } });
    await choose(page, 'sprint');
    await startRound(page);
    for (let i = 0; i < 10; i++) await answer(page);
    await page.waitForSelector('#screen-results.active', { timeout: 3000 });
    await page.click('#menu-btn');
    await page.click('#history-btn');
    await page.waitForSelector('#screen-history.active', { timeout: 3000 });
    assert.equal((await history(page)).length, 1, 'the broken list is replaced by the new round');
    assert.deepEqual(scriptErrors(log), []);
    await context.close();
});

// ── Community (WP2.5) and rules (WP2.6) ─────────────────────────────────────

const NATIVE_APP = () => { window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios' }; };

test('L-20 WP2.5 web: community mode is offered and plays 20 player problems as practice', async () => {
    const rows = Array.from({ length: 20 }, () => ({ question_text: '12 × 13', answer: 156 }));
    const { page, context, log } = await open({ signed: { rest: { community_questions: () => rows } } });
    await choose(page, 'community');
    await startRound(page);
    for (let i = 0; i < 20; i++) await answer(page);
    await page.waitForSelector('#screen-results.active');
    assert.equal(await page.isVisible('#play-again-btn'), false);
    assert.deepEqual(log.rpc, [], 'practice: nothing is submitted');
    await context.close();
});

test('L-45 WP3.7 community problems without an answer: back to the menu with a message, not a blank round', async () => {
    const { page, context } = await open({ signed: { rest: { community_questions: hangRpc } } });
    await choose(page, 'community');
    await page.click('#start-btn');
    await page.clock.runFor(3500);
    await page.clock.runFor(8500);
    await page.waitForSelector('#screen-menu.active');
    await page.waitForSelector('#toast.show');
    assert.match(await text(page, '#toast'), /Couldn't load the community problems/);
    await context.close();
});

test('L-21 WP2.5 mobile app: no community mode, no problem submission, a remembered community choice falls back to classic', async () => {
    const { page, context } = await open({ init: () => {
        window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios' };
        localStorage.setItem('quantquiz_prefs', JSON.stringify({ mode: 'community', difficulty: 'easy', timeLimit: 60 }));
    } });
    await page.click('#options-toggle');
    assert.equal(await page.locator('#community-mode-btn').count(), 0);
    assert.equal(await page.locator('.mode-btn').count(), 3);
    assert.equal(await text(page, '#play-config'), 'Classic, 60 seconds, easy');
    assert.equal(await page.isVisible('#submit-problem-btn'), false);
    await context.close();
});

test('L-22 WP2.6 every mode shows its rules on the 3-2-1 screen before the round', async () => {
    const { page, context } = await open({ init: NATIVE_APP });
    const rules = {};
    for (const mode of ['classic', 'sprint', 'zen']) {
        await choose(page, mode);
        await page.click('#start-btn');
        await page.clock.runFor(300);
        rules[mode] = await text(page, '#countdown-rules');
        assert.equal(await page.isVisible('#countdown-rules'), true, mode);
        await page.clock.runFor(3500);
        await leaveDialog(page);
        await page.click('#app-dialog-secondary');
        await page.waitForSelector('#screen-menu.active');
    }
    await page.click('#daily-mode-btn');
    await page.clock.runFor(300);
    rules.daily = await text(page, '#countdown-rules');
    assert.match(rules.classic, /60 s/);
    assert.match(rules.sprint, /10 questions/);
    assert.match(rules.zen, /Finish/);
    assert.match(rules.daily, /20 .*one attempt/);
    for (const r of Object.values(rules)) assert.ok(r.length <= 90, `short: ${r}`);
    await context.close();
});

test('L-23 WP2.6 signed in: the rules say the round is ranked and the clock does not stop', async () => {
    const { page, context } = await open({ signed: { rpc: {
        start_game: () => ({ session_id: 's', questions: PROBLEMS(150) }),
    } } });
    await page.click('#start-btn');
    await page.clock.runFor(300);
    assert.match(await text(page, '#countdown-rules'), /Ranked/);
    await context.close();
});

test('L-24 WP2.6 the bot duel shows its rules before it starts', async () => {
    const { page, context } = await open();
    await page.click('#duel-btn');
    await page.clock.runFor(1900);                                    // the bot is found, 3-2-1 begins
    assert.equal(await page.isVisible('#duel-rules'), true);
    assert.match(await text(page, '#duel-rules'), /60 seconds/);
    await context.close();
});

test('L-46 WP4.6 while a round waits for its problems the screen says so, not the last round\'s problem', async () => {
    let starts = 0;
    const { page, context } = await open({ signed: { rpc: {
        start_game: () => (++starts === 1 ? { session_id: 's1', questions: PROBLEMS(10) } : hangRpc()),
        submit_game: () => RANKED_OK,
    } } });
    await choose(page, 'sprint');
    await startRound(page);
    for (let i = 0; i < 10; i++) await answer(page);
    await page.waitForSelector('#screen-results.active');
    await page.click('#menu-btn');

    await page.click('#start-btn');
    await page.clock.runFor(3500);                                    // countdown over, server silent
    assert.doesNotMatch(await text(page, '#question-display'), /×/, 'a stale problem is on screen');
    assert.equal(await page.getAttribute('#question-card', 'aria-busy'), 'true');
    assert.match(await text(page, '#feedback'), /Loading/);
    assert.equal(await page.evaluate(() => document.getElementById('combo').classList.contains('on')), false,
        'the last round\'s combo tab is gone');
    await page.type('#answer-input', '5');                              // typing early keeps the notice
    assert.match(await text(page, '#feedback'), /Loading/);
    await page.clock.runFor(8500);                                    // timeout: practice problems
    await page.waitForFunction(() => /×/.test(document.getElementById('question-display').textContent));
    assert.equal(await page.getAttribute('#question-card', 'aria-busy'), 'false');
    assert.doesNotMatch(await text(page, '#feedback'), /Loading/);
    await context.close();
});
