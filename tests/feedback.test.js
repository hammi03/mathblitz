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
        // WP4.1.4: the pulse and jolt sit on the windows of the readout, not on the card (spec review L3)
        const sel = ['#question-card', '#combo', '#answer-input', '#score-display', '#timer-display', '#streak-display',
                     '#screen-game .problem-window', '#screen-game .score-window', '#screen-game .answer-well', '#countdown-number'];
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
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('res-hero')).animationName), 'none', 'record blink');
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
    // Review B-49: the verdict sits under the next problem, so it names the one it is about
    assert.equal((await page.textContent('#feedback')).trim(), `✗ Wrong, it's ${a * b} (${a} × ${b})`);
    await page.type('#answer-input', '4');                // typing the next answer clears it
    assert.equal((await page.textContent('#feedback')).trim(), '');
    await context.close();
});

// Review B-49: the pop sat on the "Score" label and rose off the top of small phones.
// Every frame while it is visible: no HUD text, no problem, no combo tab under it, and on screen.
for (const [w, h] of [[320, 568], [360, 640], [390, 844]]) {
    test(`F-02 at ${w}x${h} the score pop covers no readout text, not the problem or the combo tab, and stays on screen`, async () => {
        const { page, context } = await fresh({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
        await startRound(page);
        const hits = await page.evaluate(() => {
            document.getElementById('score-display').textContent    = '12340';        // a wide score
            UI.renderProblem(document.getElementById('question-display'), '2999 × 2998');  // the widest problem
            UI.showFeedback(true, 40, 4, 0, 9, '2999 × 2997');
            const pop = document.querySelector('.score-pop');
            const anim = pop.getAnimations()[0];
            anim.pause();
            const dur = anim.effect.getComputedTiming().duration;
            const others = [...document.querySelectorAll('#screen-game .hud-label, #screen-game .hud-value, #question-display, #combo.on')];
            const overlap = (r, s) => r.left < s.right && s.left < r.right && r.top < s.bottom && s.top < r.bottom;
            const found = [];
            for (let f = 0; f <= 1; f += 0.1) {
                anim.currentTime = f * dur;
                if (parseFloat(getComputedStyle(pop).opacity) < 0.1) continue;
                const r = pop.getBoundingClientRect();
                if (r.top < 0 || r.left < 0 || r.right > innerWidth) found.push(`off screen at ${f.toFixed(1)}`);
                for (const o of others)
                    if (overlap(r, o.getBoundingClientRect())) found.push(`${o.id || o.textContent.trim()} at ${f.toFixed(1)}`);
            }
            return [...new Set(found)];
        });
        assert.deepEqual(hits, []);
        await context.close();
    });
}

// Review B-50 / AK-02.5: no new effect makes a sound when sound is off
test('AK-02.5 with sound off a round makes no sound (combo step-ups, a miss, results); with sound on it does', async () => {
    const stub = () => {
        window.__osc = 0;
        class FakeAudio {
            constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
            resume() { return Promise.resolve(); }
            createGain() { return { gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} }; }
            createOscillator() {
                window.__osc++;
                return { frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} },
                         connect() {}, start() {}, stop() {}, type: 'sine' };
            }
        }
        window.AudioContext = window.webkitAudioContext = FakeAudio;
    };
    const play = async off => {
        const { page, context } = await fresh({}, off ? `localStorage.setItem('quantquiz_sound', 'off'); (${stub})()` : `(${stub})()`);
        await startRound(page, 'sprint');
        for (let i = 0; i < 10; i++) await answer(page, { wrong: i === 7 });
        await page.waitForSelector('#screen-results.active');
        await page.clock.runFor(3000);
        const n = await page.evaluate(() => window.__osc);
        await context.close();
        return n;
    };
    assert.equal(await play(true), 0, 'sound is off');
    assert.ok(await play(false) > 0, 'the stub hears sounds when sound is on');
});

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
    assert.equal((await page.textContent('#duel-feedback')).trim(), `✗ Wrong, it's ${a * b} (${a} × ${b})`);
    assert.equal(await page.textContent('#duel-my-correct'), '2 ✓');
    await page.type('#duel-input', '3');
    assert.equal((await page.textContent('#duel-feedback')).trim(), '');
    await context.close();
});

test('AK-02.4 the longest miss verdict fits on one line on a 320 px phone', async () => {
    const { page, context } = await fresh({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
    await startRound(page);
    const lines = await page.evaluate(() => {
        UI.showFeedback(false, 0, 1, 8994001, 0, '2999 × 2999');
        // The line boxes of the text itself (WP4.1.4: the verdict now starts with a drawn mark
        // element, whose own box sits a pixel lower; a wrap still moves text down a whole line)
        const walker = document.createTreeWalker(document.getElementById('feedback'), NodeFilter.SHOW_TEXT);
        const tops = new Set();
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const range = document.createRange();
            range.selectNodeContents(n);
            for (const r of range.getClientRects()) tops.add(Math.round(r.top));
        }
        return tops.size;
    });
    assert.equal(lines, 1);
    await context.close();
});

// WP4.1.4 finish review: "Delete account" and "Give up" destroy something, so they are red.
// `.modal .btn-text` (quiet grey) used to win over `.btn-text.danger`.
test('WP4.1.4 destructive actions in dialogs are red: Give up, Delete account', async () => {
    const { page, context } = await fresh();
    const colours = await page.evaluate(() => {
        const root = getComputedStyle(document.documentElement);
        const probe = document.createElement('span');
        probe.style.color = root.getPropertyValue('--miss-ink');
        document.body.appendChild(probe);
        const red = getComputedStyle(probe).color;
        UI.dialog({ title: 'Leave this round?', primary: 'Keep playing', secondary: 'Give up', danger: true });
        const giveUp = getComputedStyle(document.getElementById('app-dialog-secondary')).color;
        const del = document.getElementById('profile-delete-btn');
        del.classList.remove('hidden');
        return { red, giveUp, del: getComputedStyle(del).color };
    });
    assert.equal(colours.giveUp, colours.red, 'Give up');
    assert.equal(colours.del, colours.red, 'Delete account');
    await context.close();
});

// WP4.1.4: a miss right after a hit left the hit's "+20" in the answer window next to "✗ Wrong"
test('WP4.1.4 a miss clears the score pops of the answer before', async () => {
    const { page, context } = await fresh();
    await startRound(page);
    const pops = await page.evaluate(() => {
        UI.showFeedback(true, 20, 2, 0, 4, '12 × 13');
        const before = document.querySelectorAll('.score-pop').length;
        UI.showFeedback(false, 0, 1, 156, 0, '12 × 13');
        return { before, after: document.querySelectorAll('.score-pop').length };
    });
    assert.equal(pops.before, 1, 'the hit shows its pop');
    assert.equal(pops.after, 0, 'no pop left next to the miss');
    await context.close();
});

// Spec review L2: the pop sits at the left of the answer window and covered the first digits of
// a long answer typed within its 0.85 s; typing the next answer clears it, like the verdict
test('WP4.1.4 typing the next answer clears the score pop', async () => {
    const { page, context } = await fresh();
    await startRound(page);
    assert.equal(await page.evaluate(() => { UI.showFeedback(true, 20, 2, 0, 4, '12 × 13'); return document.querySelectorAll('.score-pop').length; }), 1);
    await page.type('#answer-input', '1');
    assert.equal(await page.locator('.score-pop').count(), 0);
    await context.close();
});

// Spec review M2: the bot is named by a drawn "Bot" plate (the 🤖 in the text is hidden); the
// honesty label must stay visible, also where the name is cut at 320 px
test('U-05 AK-04.1 the bot carries a visible Bot plate on the found screen and in the duel', async () => {
    const { page, context } = await fresh({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
    await page.click('#duel-btn');
    const check = sel => page.evaluate(s => {
        const tag = document.querySelector(`${s} .bot-tag`);
        if (!tag) return 'no tag';
        const content = getComputedStyle(tag, '::before').content;
        return { content, width: tag.getBoundingClientRect().width };
    }, sel);
    for (let i = 0; i < 40 && !(await page.locator('#duel-opp-found .bot-tag').isVisible()); i++) await page.clock.runFor(100);
    const found = await check('#duel-opp-found');
    assert.match(found.content, /Bot/, 'found screen');
    assert.ok(found.width > 10, `found screen tag is ${found.width} px`);
    await page.clock.runFor(6000);
    await page.waitForSelector('#duel-active:not(.hidden)');
    const active = await check('#duel-opp-name');
    assert.match(active.content, /Bot/, 'duel');
    assert.ok(active.width > 10, `duel tag is ${active.width} px`);
    assert.match((await check('#dr-opp-name')).content, /Bot/, 'duel result');
    await context.close();
});

// Spec review L4: every tap target is at least 44 px high, also the history and leaderboard links
test('WP4.1.4 history toggle and leaderboard name links are at least 44 px high', async () => {
    const { page, context } = await fresh({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
    const heights = await page.evaluate(() => {
        const out = {};
        for (const [cls, parent] of [['history-toggle', 'screen-history'], ['lb-name-link', 'screen-leaderboard']]) {
            const screen = document.getElementById(parent);
            screen.hidden = false; screen.classList.add('active');
            const b = document.createElement('button');
            b.className = cls; b.textContent = 'Show problems';
            screen.appendChild(b);
            out[cls] = b.getBoundingClientRect().height;
            b.remove(); screen.hidden = true; screen.classList.remove('active');
        }
        return out;
    });
    for (const [cls, h] of Object.entries(heights)) assert.ok(h >= 44, `${cls} is ${h} px`);
    await context.close();
});
