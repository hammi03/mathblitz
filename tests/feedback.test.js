// F-02 game feedback (WP4.1): combo progress, at most 3 score pops, no layout jumps,
// visible confetti, reduced motion (V-04) and haptics without navigator.vibrate.
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { startServer, openApp, answer } = require('./helpers');

let server, browser;
test.before(async () => { server = await startServer(); browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); await server?.close(); });

async function fresh(opts = {}, init) {
    const app = await openApp(browser, opts);
    if (init) await app.page.addInitScript(init);
    await app.page.clock.install({ time: new Date('2026-11-20T12:00:00Z') });
    await app.page.goto(server.url + '/');
    await app.page.waitForSelector('#start-btn');
    return app;
}

async function startRound(page, mode) {
    if (mode) {
        await page.click('#options-toggle');
        await page.click(`.mode-btn[data-mode="${mode}"]`);
        await page.click('#options-toggle');
    }
    await page.click('#start-btn');
    await page.clock.runFor(3500);
    await page.waitForSelector('#screen-game.active');
}

const combo = page => page.evaluate(() => {
    const el = document.getElementById('combo');
    return {
        on:   el.classList.contains('on'),
        mult: el.querySelector('.combo-mult')?.textContent,
        pips: el.querySelectorAll('.combo-pips i').length,
        full: el.querySelectorAll('.combo-pips i.on').length,
    };
});

// Layout position without transforms (a shake is feedback, not a layout jump)
const layoutPos = (page, sel) => page.evaluate(s => {
    let el = document.querySelector(s), x = 0, y = 0;
    while (el) { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent; }
    return { x, y };
}, sel);

test('WP4.1 combo shows the progress to the next multiplier (every 3 in a row)', async () => {
    const { page, context } = await fresh();
    await startRound(page);
    assert.equal((await combo(page)).on, false, 'hidden before the first hit');

    await answer(page);
    assert.deepEqual(await combo(page), { on: true, mult: '×1', pips: 3, full: 1 });
    await answer(page);
    assert.deepEqual(await combo(page), { on: true, mult: '×1', pips: 3, full: 2 });
    await answer(page);                                   // 3 in a row: ×2, the meter starts again
    assert.deepEqual(await combo(page), { on: true, mult: '×2', pips: 3, full: 0 });
    assert.equal(await page.evaluate(() => document.getElementById('combo').classList.contains('hot')), true);
    await answer(page);
    assert.deepEqual(await combo(page), { on: true, mult: '×2', pips: 3, full: 1 });

    await answer(page, { wrong: true });                  // a miss resets the combo
    assert.equal((await combo(page)).on, false);
    await context.close();
});

test('WP4.1 edge case: at most 3 score pops in the DOM, however fast the answers come', async () => {
    const { page, context } = await fresh();
    await startRound(page);
    const most = await page.evaluate(() => {
        let max = 0;
        for (let i = 0; i < 10; i++) {
            UI.showFeedback(true, 10, 1, 0, i + 1);
            max = Math.max(max, document.querySelectorAll('.score-pop').length);
        }
        return max;
    });
    assert.ok(most <= 3, `${most} score pops at once`);
    assert.ok(most >= 1);
    await context.close();
});

test('AK-02.4 feedback moves neither the question nor the input (right and wrong)', async () => {
    const { page, context } = await fresh();
    await startRound(page);
    for (const wrong of [false, false, false, true]) {
        const q0 = await layoutPos(page, '#question-display');
        const i0 = await layoutPos(page, '#answer-input');
        const [a, b] = (await page.textContent('#question-display')).split('×').map(x => parseInt(x, 10));
        await page.fill('#answer-input', String(a * b + (wrong ? 1 : 0)));
        await page.press('#answer-input', 'Enter');
        const q1 = await layoutPos(page, '#question-display');
        const i1 = await layoutPos(page, '#answer-input');
        for (const [p0, p1, name] of [[q0, q1, 'question'], [i0, i1, 'input']]) {
            assert.ok(Math.abs(p0.x - p1.x) <= 2 && Math.abs(p0.y - p1.y) <= 2,
                `${name} moved from ${JSON.stringify(p0)} to ${JSON.stringify(p1)} (wrong=${wrong})`);
        }
        await page.clock.runFor(1000);
    }
    await context.close();
});

test('WP4.1 confetti for a new best is drawn in token colours (not transparent)', async () => {
    const { page, context } = await fresh({}, () => localStorage.setItem('quantquiz_best_sprint_easy', '999'));
    await startRound(page, 'sprint');
    for (let i = 0; i < 10; i++) await answer(page);
    await page.waitForSelector('#screen-results.active');
    for (let i = 0; i < 20 && !(await page.locator('.confetti i').count()); i++) await page.clock.runFor(50);
    const colours = await page.$$eval('.confetti i', bits => [...new Set(bits.map(b => getComputedStyle(b).backgroundColor))]);
    assert.ok(colours.length >= 3, `only ${colours.join(', ')}`);
    for (const c of colours) assert.notEqual(c, 'rgba(0, 0, 0, 0)', 'transparent confetti');
    await context.close();
});

test('V-04 AK-02.1 reduced motion: no CSS animation on the feedback elements, no score pops, no confetti', async () => {
    const { page, context } = await fresh({ reducedMotion: 'reduce' },
        () => localStorage.setItem('quantquiz_best_sprint_easy', '999'));
    await startRound(page, 'sprint');
    for (let i = 0; i < 3; i++) await answer(page);
    await page.fill('#answer-input', '1');
    await page.press('#answer-input', 'Enter');           // a wrong answer: the shake must not run either
    const names = await page.evaluate(() => {
        const sel = ['#question-card', '#combo', '#answer-input', '#score-display', '#timer-display', '#streak-display'];
        const out = {};
        for (const s of sel) {
            const el = document.querySelector(s);
            out[s] = getComputedStyle(el).animationName;
            out[s + '::after'] = getComputedStyle(el, '::after').animationName;
        }
        return out;
    });
    for (const [el, name] of Object.entries(names)) assert.equal(name, 'none', `${el} animates (${name})`);
    assert.equal(await page.locator('.score-pop').count(), 0, 'score pop with reduced motion');

    for (let i = 0; i < 6; i++) await answer(page);
    await page.waitForSelector('#screen-results.active');
    await page.clock.runFor(2000);
    assert.equal(await page.locator('.confetti').count(), 0, 'confetti with reduced motion');
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.result-hero')).animationName), 'none');
    assert.match(await page.textContent('#results-title'), /New best/);
    await context.close();
});

test('AK-02.6 without navigator.vibrate the combo steps and the results run without errors', async () => {
    const { page, context, log } = await fresh({}, () => { delete Navigator.prototype.vibrate; });
    assert.equal(await page.evaluate(() => 'vibrate' in navigator), false);
    await startRound(page, 'sprint');
    for (let i = 0; i < 10; i++) await answer(page);
    await page.waitForSelector('#screen-results.active');
    assert.deepEqual(log.errors.filter(e => !/Failed to load resource|ERR_FAILED/.test(e)), []);
    await context.close();
});

test('AK-02.2 a wrong answer stays readable: "Wrong, it\'s N" stays until the next answer is typed', async () => {
    const { page, context } = await fresh();
    await startRound(page);
    const [a, b] = (await page.textContent('#question-display')).split('×').map(x => parseInt(x, 10));
    await page.fill('#answer-input', String(a * b + 1));
    await page.press('#answer-input', 'Enter');
    await page.clock.runFor(1500);                        // the next question is on screen by now
    assert.notEqual(await page.textContent('#question-display'), `${a} × ${b}`);
    assert.equal((await page.textContent('#feedback')).trim(), `✗ Wrong, it's ${a * b}`);
    await page.type('#answer-input', '4');                // typing the next answer clears it
    assert.equal((await page.textContent('#feedback')).trim(), '');
    await context.close();
});

for (const width of [320, 390]) {
    test(`F-02 at ${width} px the score pop covers neither the clock nor the score itself`, async () => {
        const { page, context } = await fresh({ viewport: { width, height: 640 } });
        await startRound(page);
        const hits = await page.evaluate(() => {
            document.getElementById('score-display').textContent = '1230';   // a wide score
            UI.showFeedback(true, 40, 4, 0, 9);
            const pop = document.querySelector('.score-pop').getBoundingClientRect();
            const overlap = (r, s) => r.left < s.right && s.left < r.right && r.top < s.bottom && s.top < r.bottom;
            return ['timer-display', 'timer-label', 'score-display'].filter(id =>
                overlap(pop, document.getElementById(id).getBoundingClientRect()));
        });
        assert.deepEqual(hits, []);
        await context.close();
    });
}

test('Bot duel: my "✓" counter counts my right answers, and a miss stays readable until I type', async () => {
    const { page, context } = await fresh();
    await page.click('#duel-btn');
    for (let i = 0; i < 80 && !(await page.isVisible('#duel-active')); i++) await page.clock.runFor(100);
    await answer(page, { q: '#duel-question', input: '#duel-input' });
    await answer(page, { q: '#duel-question', input: '#duel-input' });
    assert.equal(await page.textContent('#duel-my-correct'), '2 ✓');

    const [a, b] = (await page.textContent('#duel-question')).split('×').map(x => parseInt(x, 10));
    await page.fill('#duel-input', String(a * b + 1));
    await page.press('#duel-input', 'Enter');
    await page.clock.runFor(1000);
    assert.notEqual(await page.textContent('#duel-question'), `${a} × ${b}`);
    assert.equal((await page.textContent('#duel-feedback')).trim(), `✗ Wrong, it's ${a * b}`);
    assert.equal(await page.textContent('#duel-my-correct'), '2 ✓');
    await page.type('#duel-input', '3');
    assert.equal((await page.textContent('#duel-feedback')).trim(), '');
    await context.close();
});
