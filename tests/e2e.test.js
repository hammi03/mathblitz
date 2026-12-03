// Browser flows as a guest, Supabase blocked (V-01 sprint, V-02 share, V-03 bot duel, V-06 network).
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { startServer, openApp, signedIn } = require('./helpers');

let server, browser;
test.before(async () => { server = await startServer(); browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); await server?.close(); });

// Open the app with a fake clock so countdowns and the 60 s duel don't run in real time.
async function fresh(opts = {}, init) {
    const app = await openApp(browser, opts);
    if (init) await app.page.addInitScript(init);
    await app.page.clock.install({ time: new Date('2026-11-20T12:00:00Z') });
    await app.page.goto(server.url + '/');
    await app.page.waitForSelector('#start-btn');
    return app;
}

// "a × b" -> product
const solve = async (page, sel) => {
    const [a, b] = (await page.textContent(sel)).split('×').map(s => parseInt(s, 10));
    return a * b;
};

// Answers the current question (wrong = off by one), then lets the fake clock run until the next
// question is on screen or the round is over, like a player who waits for the next question.
async function answer(page, { q = '#question-display', input = '#answer-input', wrong = false } = {}) {
    const before = await page.textContent(q);
    const [a, b] = before.split('×').map(x => parseInt(x, 10));
    await page.fill(input, String(a * b + (wrong ? 1 : 0)));
    await page.press(input, 'Enter');
    for (let i = 0; i < 40; i++) {
        await page.clock.runFor(50);
        if ((await page.textContent(q)) !== before) return;
    }
}

async function chooseSprint(page) {
    await page.click('#options-toggle');
    await page.click('.mode-btn[data-mode="sprint"]');
    await page.click('#options-toggle');
}

// Plays one full sprint round; wrongAt = indexes (0-based) answered wrongly
async function playSprint(page, { wrongAt = [] } = {}) {
    await page.click('#start-btn');
    await page.clock.runFor(3500);                       // countdown
    await page.waitForSelector('#answer-input');
    for (let i = 0; i < 10; i++) {
        await answer(page, { wrong: wrongAt.includes(i) });
    }
    await page.waitForSelector('#screen-results.active');
}

// ── V-01 ────────────────────────────────────────────────────────────────────

test('V-01 sprint as a guest: play to the result screen, Share is there', async () => {
    const { page, context, log } = await fresh();
    await chooseSprint(page);
    await playSprint(page, { wrongAt: [3] });
    assert.equal(await page.isVisible('#share-btn'), true);
    assert.match(await page.textContent('#res-correct'), /9/);
    assert.deepEqual(log.errors.filter(e => !/Failed to load resource|ERR_FAILED/.test(e)), []);
    await context.close();
});

test('WP1.3 the answer field keeps only an integer; text is never graded', async () => {
    const { page, context } = await fresh();
    await chooseSprint(page);
    await page.click('#start-btn');
    await page.clock.runFor(3500);
    await page.waitForSelector('#answer-input');
    const question = await page.textContent('#question-display');

    await page.type('#answer-input', '4a2');
    assert.equal(await page.inputValue('#answer-input'), '42');
    await page.fill('#answer-input', 'abc');
    assert.equal(await page.inputValue('#answer-input'), '');
    await page.press('#answer-input', 'Enter');                    // nothing to grade
    await page.clock.runFor(500);
    assert.equal(await page.textContent('#question-display'), question);
    assert.equal(await page.evaluate(() => Game.snapshot().questionIdx), 0);
    await context.close();
});

// ── B-02 ranked vs practice: the leave dialog and the clock ────────────────

async function chooseClassic30(page) {
    await page.click('#options-toggle');
    await page.click('.mode-btn[data-mode="classic"]');
    await page.click('[data-time="30"]');
    await page.click('#options-toggle');
}

async function openLeaveDialog(page) {
    await page.evaluate(() => history.back());
    await page.waitForSelector('#app-dialog.active');
    return page.textContent('#app-dialog-body');
}

test('B-02 practice classic (guest): the leave dialog pauses the clock', async () => {
    const { page, context } = await fresh();
    await chooseClassic30(page);
    await page.click('#start-btn');
    await page.clock.runFor(3500);
    await page.waitForSelector('#answer-input');
    await page.clock.runFor(5000);
    const before = await page.textContent('#timer-display');
    assert.match(await openLeaveDialog(page), /The clock is paused while you decide\./);
    await page.clock.runFor(10_000);
    assert.equal(await page.textContent('#timer-display'), before);
    await page.click('#app-dialog-primary');
    await page.clock.runFor(2000);
    assert.equal(Number(await page.textContent('#timer-display')), Number(before) - 2);
    await context.close();
});

test('B-02 ranked classic (signed in, fake backend): the clock keeps running, the round ends on time, the score is submitted', async () => {
    const app = await openApp(browser);
    await signedIn(app, { rpc: {
        start_game:  () => ({ session_id: 'session-1', questions: Array.from({ length: 150 }, () => ({ a: 12, b: 13 })) }),
        submit_game: () => ({ ok: true, score: 20, correct: 2, wrong: 0, best_streak: 2, elapsed: 30.4,
                              old_xp: 0, total_xp: 20, current_streak: 1, longest_streak: 1 }),
    } });
    const { page, context, log } = app;
    await page.clock.install({ time: new Date('2026-11-20T12:00:00Z') });
    await page.goto(server.url + '/');
    await page.waitForSelector('#user-loggedin:not(.hidden)');
    await chooseClassic30(page);
    await page.click('#start-btn');
    await page.clock.runFor(3500);
    await page.waitForFunction(() => document.getElementById('question-display').textContent.includes('12 × 13'));
    await answer(page);
    await answer(page);
    const before = Number(await page.textContent('#timer-display'));
    assert.match(await openLeaveDialog(page), /Ranked round: the clock keeps running\./);
    await page.clock.runFor(10_000);
    assert.equal(Number(await page.textContent('#timer-display')), before - 10);
    await page.clock.runFor(30_000);                       // time runs out with the dialog still open
    await page.waitForSelector('#screen-results.active');
    assert.equal(await page.isVisible('#app-dialog.active'), false, 'the leave dialog closes when the round ends');
    await page.waitForFunction(() => document.getElementById('save-status').textContent.includes('saved'));
    assert.deepEqual(log.rpc.map(c => c.name), ['start_game', 'submit_game']);
    assert.deepEqual(log.rpc[1].body, { p_session: 'session-1', p_answers: [156, 156] });
    await context.close();
});

// ── V-02 ────────────────────────────────────────────────────────────────────

// Stubs for navigator.share / canShare / clipboard; calls are recorded on window.__calls
const stubs = ({ share, canShare, clipboard, abort = false }) => `
    window.__calls = { share: [], clip: [] };
    ${share ? `navigator.share = async d => { window.__calls.share.push({ text: d.text, files: (d.files||[]).map(f => f.name + ':' + f.type) });
                   ${abort ? "throw new DOMException('closed', 'AbortError');" : ''} };`
            : 'Object.defineProperty(navigator, "share", { value: undefined, configurable: true });'}
    ${canShare ? 'navigator.canShare = () => true;' : 'Object.defineProperty(navigator, "canShare", { value: undefined, configurable: true });'}
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText: async t => { ${clipboard ? 'window.__calls.clip.push(t);' : "throw new Error('denied');"} } } });
`;

async function toResult(opts) {
    const app = await fresh({}, stubs(opts));
    await chooseSprint(app.page);
    await playSprint(app.page);
    // The card is rendered ahead of the tap; give it time (real time: canvas work isn't on the fake clock)
    await app.page.waitForFunction(() => true);
    await app.page.clock.runFor(500);
    return app;
}
const calls = page => page.evaluate(() => window.__calls);

test('V-02a AK-04.11 share with image: files + text, file name quantquiz-result.png', async () => {
    const { page, context } = await toResult({ share: true, canShare: true, clipboard: true });
    await page.waitForTimeout(1500);   // real time for the canvas render
    await page.click('#share-btn');
    const c = await calls(page);
    assert.equal(c.share.length, 1);
    assert.deepEqual(c.share[0].files, ['quantquiz-result.png:image/png']);
    assert.match(c.share[0].text, /Beat me: .*utm_source=share.*utm_campaign=sprint/s);
    await context.close();
});

test('V-02b AK-04.12 share without file support: text only', async () => {
    const { page, context } = await toResult({ share: true, canShare: false, clipboard: true });
    await page.click('#share-btn');
    const c = await calls(page);
    assert.equal(c.share.length, 1);
    assert.deepEqual(c.share[0].files, []);
    await context.close();
});

test('V-02c AK-04.12 no share API: clipboard, "Copied! ✓" for 2 s, then "↗ Share"', async () => {
    const { page, context } = await toResult({ share: false, canShare: false, clipboard: true });
    await page.click('#share-btn');
    await page.waitForFunction(() => document.getElementById('share-btn').textContent.includes('Copied'));
    assert.equal((await calls(page)).clip.length, 1);
    await page.clock.runFor(2100);
    assert.equal((await page.textContent('#share-btn')).trim(), '↗ Share');
    await context.close();
});

test('V-02d AK-04.13 share and clipboard both fail: copy dialog with the text selected', async () => {
    const { page, context } = await toResult({ share: false, canShare: false, clipboard: false });
    await page.click('#share-btn');
    await page.waitForSelector('#copy-field');
    assert.match(await page.inputValue('#copy-field'), /Beat me:/);
    assert.equal(await page.isVisible('#app-dialog-primary'), true);
    await context.close();
});

test('V-02e AK-04.14 closing the share sheet: no error, no dialog, button unchanged', async () => {
    const { page, context, log } = await toResult({ share: true, canShare: false, clipboard: true, abort: true });
    await page.click('#share-btn');
    await page.clock.runFor(300);
    assert.equal((await page.textContent('#share-btn')).trim(), '↗ Share');
    assert.equal(await page.locator('#copy-field').count(), 0);
    assert.equal((await calls(page)).clip.length, 0, 'must not fall through to the clipboard');
    assert.deepEqual(log.errors.filter(e => /Abort/.test(e)), []);
    await context.close();
});

test('V-02f AK-04.16 tap before the card is ready: still shares, as text', async () => {
    const app = await fresh({}, stubs({ share: true, canShare: true, clipboard: true }));
    const { page, context } = app;
    await page.evaluate(() => { ShareCard.render = () => new Promise(() => {}); });   // never finishes
    await chooseSprint(page);
    await playSprint(page);
    await page.click('#share-btn');
    const c = await calls(page);
    assert.equal(c.share.length, 1);
    assert.deepEqual(c.share[0].files, []);
    assert.match(c.share[0].text, /Beat me:/);
    await context.close();
});

test('V-02g AK-04.15 after "Play again" the share belongs to the latest round', async () => {
    const { page, context } = await toResult({ share: true, canShare: false, clipboard: true });
    await page.click('#share-btn');
    const first = (await calls(page)).share[0].text;
    await page.click('#play-again-btn');
    await page.clock.runFor(3500);
    for (let i = 0; i < 10; i++) {   // second round: every answer wrong
        await answer(page, { wrong: true });
    }
    await page.waitForSelector('#screen-results.active');
    await page.click('#share-btn');
    const c = await calls(page);
    assert.equal(c.share.length, 2);
    assert.match(first, /10\/10/);
    assert.match(c.share[1].text, /0\/10/);
    await context.close();
});

test('AK-04.10 Share is on the result screen of every mode; in Daily it is primary and Play again is hidden', async () => {
    const { page, context } = await fresh();
    await page.click('#daily-mode-btn');   // guest daily: starts straight away or opens the mode
    // Daily uses the same start button path; fall back to Play if the card only selects the mode
    if (!(await page.isVisible('#countdown-overlay.active, #screen-game.active'))) await page.click('#start-btn');
    await page.clock.runFor(3500);
    for (let i = 0; i < 20; i++) {
        await answer(page);
    }
    await page.waitForSelector('#screen-results.active');
    assert.equal(await page.isVisible('#share-btn'), true);
    assert.match(await page.getAttribute('#share-btn', 'class'), /btn-primary/);
    assert.equal(await page.isVisible('#play-again-btn'), false);
    await context.close();
});

// ── V-03 ────────────────────────────────────────────────────────────────────

async function startDuel(page) {
    await page.click('#duel-btn');
    await page.waitForSelector('#duel-searching:not(.hidden)');
}
// Runs the fake clock until the duel input is shown
async function untilDuelActive(page) {
    for (let i = 0; i < 80 && !(await page.isVisible('#duel-active')); i++) await page.clock.runFor(100);
    assert.equal(await page.isVisible('#duel-active'), true, 'duel never became active');
}
const txt = async (page, id) => (await page.textContent('#' + id)).trim();

test('V-03a AK-04.1 search, bot label, countdown 3-2-1-GO, then the duel screen', async () => {
    const { page, context } = await fresh();
    await startDuel(page);
    assert.equal(await page.isVisible('#duel-pre-search'), true);
    await page.clock.runFor(1900);
    assert.equal(await txt(page, 'duel-found-label'), 'Online duels are coming soon. Warm up against our bot!');
    assert.match(await txt(page, 'duel-opp-found'), /^🤖/);
    const seen = [];
    for (let i = 0; i < 45; i++) {
        const n = await txt(page, 'duel-countdown-num');
        if (n && seen.at(-1) !== n) seen.push(n);
        await page.clock.runFor(100);
    }
    assert.deepEqual(seen.filter(n => ['3', '2', '1', 'GO!'].includes(n)), ['3', '2', '1', 'GO!']);
    await untilDuelActive(page);
    await context.close();
});

test('V-03b AK-04.2/04.3/04.4/04.9 scoring, timer, result, no Supabase traffic', async () => {
    const { page, context, log } = await fresh();
    await startDuel(page);
    await untilDuelActive(page);

    // 4 right -> 10+10+20+20 = 60, then 1 wrong -> still 60
    const scores = [];
    for (let i = 0; i < 5; i++) {
        const answer = await solve(page, '#duel-question');
        await page.fill('#duel-input', String(i === 4 ? answer + 1 : answer));
        await page.press('#duel-input', 'Enter');
        await page.clock.runFor(300);
        scores.push(await txt(page, 'duel-my-score'));
    }
    assert.deepEqual(scores, ['10', '20', '40', '60', '60']);

    // Timer: one value per second, bar falls with it, warning colour at <= 20 s
    const t0 = parseInt(await txt(page, 'duel-timer'), 10);
    await page.clock.runFor(10_000);
    const t1 = parseInt(await txt(page, 'duel-timer'), 10);
    assert.ok(t0 - t1 >= 9 && t0 - t1 <= 11, `timer went ${t0} -> ${t1} in 10 s`);
    const bar = await page.$eval('#duel-progress', el => parseFloat(el.style.width));
    assert.ok(Math.abs(bar - (t1 / 60) * 100) < 2, `bar ${bar} vs timer ${t1}`);
    await page.clock.runFor(30_000);
    assert.ok(parseInt(await txt(page, 'duel-timer'), 10) <= 20);
    assert.notEqual(await page.$eval('#duel-clock', el => el.style.color), '');

    await page.clock.runFor(21_000);
    await page.waitForSelector('#duel-result:not(.hidden)');
    assert.match(await txt(page, 'duel-result-title'), /^(Victory!|Defeat|Draw!)$/);
    assert.equal(await txt(page, 'dr-my-score'), '60');
    assert.match(await txt(page, 'dr-my-correct'), /^4/);
    assert.match(await txt(page, 'dr-opp-correct'), /✓/);
    assert.deepEqual(log.supabase, [], 'a bot duel must not touch Supabase');
    await context.close();
});

test('V-03c AK-04.5 give up: dialog pauses the duel; Keep playing resumes; Give up leaves', async () => {
    const { page, context } = await fresh();
    await startDuel(page);
    await untilDuelActive(page);
    await page.clock.runFor(5000);
    const before = parseInt(await txt(page, 'duel-timer'), 10);
    await page.click('#forfeit-btn');
    await page.waitForSelector('#app-dialog.active, #app-dialog:not(.hidden)');
    assert.match(await txt(page, 'app-dialog-title'), /Give up this duel\?/);
    await page.clock.runFor(3000);
    assert.equal(parseInt(await txt(page, 'duel-timer'), 10), before, 'time passed while the dialog was open');
    await page.click('#app-dialog-primary');   // Keep playing
    await page.clock.runFor(2000);
    assert.ok(parseInt(await txt(page, 'duel-timer'), 10) < before);
    const focused = await page.evaluate(() => document.activeElement?.id);
    assert.equal(focused, 'duel-input', 'focus returns to the input');

    await page.click('#forfeit-btn');
    await page.waitForSelector('#app-dialog-secondary');
    await page.click('#app-dialog-secondary');   // Give up
    await page.waitForSelector('#screen-menu.active');
    await context.close();
});

test('V-03d AK-04.6 Cancel in the search phase and Menu in the result stop all duel activity', async () => {
    const { page, context, log } = await fresh();
    await startDuel(page);
    await page.clock.runFor(300);
    await page.click('#cancel-duel-btn');
    await page.waitForSelector('#screen-menu.active');
    await page.clock.runFor(10_000);
    assert.equal(await page.isVisible('#screen-menu'), true, 'the bot must not pull us back into the duel');
    assert.equal(await page.locator('#screen-duel.active').count(), 0);

    await startDuel(page);
    await untilDuelActive(page);
    await page.clock.runFor(61_000);
    await page.waitForSelector('#duel-result:not(.hidden)');
    await page.click('#duel-menu-btn');
    await page.waitForSelector('#screen-menu.active');
    const oppScore = () => page.evaluate(() => document.getElementById('duel-opp-score').textContent);
    const before = await oppScore();
    await page.clock.runFor(20_000);
    assert.equal(await oppScore(), before);
    assert.deepEqual(log.errors.filter(e => !/Failed to load resource|ERR_FAILED/.test(e)), []);
    await context.close();
});

test('V-03e AK-04.7 Duel again starts clean: score, clock and input reset', async () => {
    const { page, context } = await fresh();
    await startDuel(page);
    await untilDuelActive(page);
    await page.fill('#duel-input', String(await solve(page, '#duel-question')));
    await page.press('#duel-input', 'Enter');
    await page.clock.runFor(61_000);
    await page.waitForSelector('#duel-result:not(.hidden)');
    await page.click('#duel-again-btn');
    await untilDuelActive(page);
    assert.equal(await txt(page, 'duel-my-score'), '0');
    assert.equal(await txt(page, 'duel-opp-score'), '0');
    assert.equal(await page.inputValue('#duel-input'), '');
    assert.ok(parseInt(await txt(page, 'duel-timer'), 10) >= 59);
    await context.close();
});

test('V-03f AK-04.8 double Enter grades one answer only', async () => {
    const { page, context } = await fresh();
    await startDuel(page);
    await untilDuelActive(page);
    const answer = await solve(page, '#duel-question');
    await page.fill('#duel-input', String(answer));
    await page.press('#duel-input', 'Enter');
    await page.press('#duel-input', 'Enter');
    await page.clock.runFor(400);
    assert.equal(await txt(page, 'duel-my-score'), '10');
    await context.close();
});

// ── V-06 ────────────────────────────────────────────────────────────────────

test('V-06 AK-05.3/05.4 requests only go to our origin, jsdelivr, Supabase (blocked) or /_vercel/', async () => {
    const { page, context, log } = await fresh();
    await chooseSprint(page);
    await playSprint(page);
    const allowed = new Set([server.url, 'https://cdn.jsdelivr.net']);
    const stray = [...log.origins].filter(o => !allowed.has(o) && !/\.supabase\.co$/.test(new URL(o).hostname));
    assert.deepEqual(stray, []);
    await context.close();
});

// ── Found while building the tests ──────────────────────────────────────────

test('AK-05.4 supabase-js CDN unreachable: guest still plays a sprint and can share the result', async () => {
    const app = await openApp(browser, { blockCdn: true });
    const { page, context, log } = app;
    await page.addInitScript(stubs({ share: true, canShare: false, clipboard: true }));
    await page.clock.install({ time: new Date('2026-11-20T12:00:00Z') });
    await page.goto(server.url + '/');
    await chooseSprint(page);
    await playSprint(page);
    await page.click('#share-btn');
    const c = await calls(page);
    assert.equal(c.share.length, 1, 'Share did nothing');
    assert.match(c.share[0].text, /10\/10/);
    assert.deepEqual(log.errors.filter(e => /ReferenceError|TypeError/.test(e)), []);
    await context.close();
});
