// WP4.5 number pad on touch screens: keys (B-27), touch targets, no OS keyboard, focus
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { startServer, openApp } = require('./helpers');

let server, browser;
test.before(async () => { server = await startServer(); browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); await server?.close(); });

async function phone(viewport = { width: 390, height: 844 }) {
    const app = await openApp(browser, { viewport, isMobile: true, hasTouch: true });
    await app.page.clock.install({ time: new Date('2026-11-20T12:00:00Z') });
    await app.page.goto(server.url + '/');
    await app.page.waitForSelector('#start-btn');
    assert.equal(await app.page.evaluate(() => matchMedia('(pointer: coarse)').matches), true, 'test needs a coarse pointer');
    return app;
}

async function startRound(page) {
    await page.click('#start-btn');
    await page.clock.runFor(3500);
    await page.waitForSelector('#screen-game.active');
}

const keys = (page, scope) => page.$$eval(`${scope} .numpad .key`, ks => ks.map(k => ({
    key: k.dataset.key, label: k.textContent, aria: k.getAttribute('aria-label'),
    ...(({ left, top, width, height, bottom, right }) => ({ left, top, width, height, bottom, right }))(k.getBoundingClientRect()),
})));

test('B-27 the pad has 0-9, Delete, Clear and Enter, and no minus key (every answer is positive)', async () => {
    const { page, context } = await phone();
    await startRound(page);
    const ks = await keys(page, '#screen-game');
    assert.deepEqual(ks.map(k => k.key).sort(), ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', 'del', 'enter'].sort());
    assert.equal(ks.find(k => k.key === 'del').aria, 'Delete');
    assert.equal(ks.find(k => k.key === 'clear').aria, 'Clear');
    await context.close();
});

for (const viewport of [{ width: 320, height: 568 }, { width: 360, height: 640 }, { width: 375, height: 667 }, { width: 390, height: 844 }]) {
    test(`WP4.5 at ${viewport.width}x${viewport.height}: every key is at least 44×44 px and on screen without scrolling`, async () => {
        const { page, context } = await phone(viewport);
        await startRound(page);
        for (const k of await keys(page, '#screen-game')) {
            assert.ok(k.width >= 44 && k.height >= 44, `key ${k.key} is ${Math.round(k.width)}×${Math.round(k.height)}`);
            assert.ok(k.top >= 0 && k.bottom <= viewport.height && k.left >= 0 && k.right <= viewport.width,
                `key ${k.key} is off screen (bottom ${Math.round(k.bottom)})`);
        }
        for (const sel of ['#quit-btn', '#question-display', '#answer-input']) {
            const r = await page.locator(sel).boundingBox();
            assert.ok(r && r.y >= 0 && r.y + r.height <= viewport.height, `${sel} off screen`);
        }
        const footer = await page.locator('#quit-btn').boundingBox();
        assert.ok(footer.height >= 44, `Quit is ${footer.height} px high`);
        await context.close();
    });
}

test('WP4.5 the pad types into the field, keeps the focus there and needs no OS keyboard', async () => {
    const { page, context } = await phone();
    await startRound(page);
    assert.equal(await page.getAttribute('#answer-input', 'inputmode'), 'none');
    const tap = k => page.tap(`#screen-game .numpad .key[data-key="${k}"]`);
    await tap('1'); await tap('2'); await tap('3');
    assert.equal(await page.inputValue('#answer-input'), '123');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'answer-input');
    await tap('del');
    assert.equal(await page.inputValue('#answer-input'), '12');
    await tap('clear');
    assert.equal(await page.inputValue('#answer-input'), '');
    for (let i = 0; i < 12; i++) await tap('9');
    assert.equal(await page.inputValue('#answer-input'), '999999999', 'at most 9 digits');
    await tap('clear');

    const before = await page.textContent('#question-display');
    const [a, b] = before.split('×').map(x => parseInt(x, 10));
    for (const d of String(a * b)) await tap(d);
    await tap('enter');
    await page.clock.runFor(800);
    assert.notEqual(await page.textContent('#question-display'), before);
    assert.equal(await page.evaluate(() => Game.snapshot().correct), 1, 'graded as correct');
    await context.close();
});

test('WP4.5 the duel pad has the same keys and works the same', async () => {
    const { page, context } = await phone({ width: 360, height: 640 });
    await page.click('#duel-btn');
    await page.clock.runFor(6000);
    await page.waitForSelector('#duel-active:not(.hidden)');
    const ks = await keys(page, '#screen-duel');
    assert.deepEqual(ks.map(k => k.key).sort(), ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', 'del', 'enter'].sort());
    for (const k of ks) {
        assert.ok(k.width >= 44 && k.height >= 44, `duel key ${k.key} is ${Math.round(k.width)}×${Math.round(k.height)}`);
        assert.ok(k.bottom <= 640, `duel key ${k.key} off screen`);
    }
    await page.tap('#screen-duel .numpad .key[data-key="7"]');
    assert.equal(await page.inputValue('#duel-input'), '7');
    await context.close();
});

test('WP4.5 with a mouse (fine pointer) there is no pad and the field keeps the numeric keyboard hint', async () => {
    const app = await openApp(browser, { hasTouch: false });
    const { page, context } = app;
    await page.clock.install({ time: new Date('2026-11-20T12:00:00Z') });
    await page.goto(server.url + '/');
    await page.waitForSelector('#start-btn');
    await startRound(page);
    assert.equal(await page.isVisible('#screen-game .numpad'), false);
    assert.equal(await page.isVisible('#submit-btn'), true);
    assert.equal(await page.getAttribute('#answer-input', 'inputmode'), 'numeric');
    await context.close();
});

// B-53 (WP4.1.4 finish review): after a round started from a scrolled menu, the results opened
// scrolled down on short phones: our own history.back() on the results let the browser restore
// the menu's old scroll offset. Fixed with history.scrollRestoration = 'manual'.
for (const [w, h] of [[360, 640], [320, 568]]) {
    test(`B-53 at ${w}x${h} the results start at the top when the last answer is tapped on the pad`, async () => {
        const { page, context } = await phone({ width: w, height: h });
        await page.click('#options-toggle');
        await page.click('.mode-btn[data-mode="sprint"]');
        await page.click('#options-toggle');
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        assert.ok(await page.evaluate(() => scrollY > 0), 'the round must start from a scrolled menu');
        await startRound(page);
        for (let i = 0; i < 10; i++) {
            const [a, b] = (await page.textContent('#question-display')).split('×').map(x => parseInt(x, 10));
            for (const d of String(a * b)) await page.tap(`#screen-game .numpad .key[data-key="${d}"]`);
            await page.tap('#screen-game .numpad .key[data-key="enter"]');
            await page.clock.runFor(200);
        }
        await page.waitForSelector('#screen-results.active');
        await page.clock.runFor(500);
        assert.ok(await page.evaluate(() => document.documentElement.scrollHeight > innerHeight), 'the results must be taller than the screen for this test');
        assert.equal(await page.evaluate(() => scrollY), 0);
        assert.ok(await page.evaluate(() => document.getElementById('results-sub').getBoundingClientRect().top >= 0), 'mode plate on screen');
        await context.close();
    });
}
