// AK-01.4 / V-05: no horizontal scroll on any screen at four viewports; screenshots for the visual review.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { startServer, openApp } = require('./helpers');

const VIEWPORTS = [[320, 568], [360, 640], [390, 844], [768, 1024]];
const SHOTS = path.join(__dirname, 'screenshots');
const LONG_NAME = 'AVeryLongPlayerNameThatKeepsGoing_1234567890';

let server, browser;
test.before(async () => { fs.mkdirSync(SHOTS, { recursive: true }); server = await startServer(); browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); await server?.close(); });

async function check(page, label, [w, h]) {
    await page.evaluate(() => document.fonts.ready);
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    await page.screenshot({ path: path.join(SHOTS, `${label}-${w}x${h}.png`) });
    assert.ok(m.sw <= m.iw, `${label} at ${w}x${h}: scrollWidth ${m.sw} > innerWidth ${m.iw}`);
}

async function answer(page, { q, input }) {
    const before = await page.textContent(q);
    const [a, b] = before.split('×').map(x => parseInt(x, 10));
    await page.fill(input, String(a * b));
    await page.press(input, 'Enter');
    for (let i = 0; i < 40; i++) {
        await page.clock.runFor(50);
        if ((await page.textContent(q)) !== before) return;
    }
}

for (const vp of VIEWPORTS) {
    const [w, h] = vp;
    test(`no horizontal scroll at ${w}x${h}: every screen and overlay`, async () => {
        const { page, context } = await openApp(browser, { viewport: { width: w, height: h } });
        await page.clock.install({ time: new Date('2026-11-20T12:00:00Z') });
        await page.goto(server.url + '/');
        await page.waitForSelector('#start-btn');

        await check(page, 'menu', vp);
        await page.click('#options-toggle');
        await check(page, 'menu-options', vp);
        await page.click('#options-toggle');

        // auth modal
        await page.click('#sign-in-menu-btn');
        await page.waitForSelector('#auth-modal.active');
        await check(page, 'auth', vp);
        await page.click('#auth-close');

        // history (empty state) and leaderboard (no backend answering)
        await page.click('#history-btn');
        await check(page, 'history', vp);
        await page.click('#history-back');
        await page.click('#leaderboard-btn');
        await page.clock.runFor(1000);
        await check(page, 'leaderboard', vp);
        if (await page.isVisible('#lb-back')) await page.click('#lb-back');

        // game: classic, a few answers, then Sprint for the result screen
        await page.click('#start-btn');
        await page.clock.runFor(3500);
        await answer(page, { q: '#question-display', input: '#answer-input' });
        await check(page, 'game', vp);
        await page.click('#quit-btn');
        if (await page.isVisible('#app-dialog-secondary')) {
            await check(page, 'dialog', vp);
            await page.click('#app-dialog-secondary');
        }
        await page.waitForSelector('#screen-menu.active');

        await page.click('#options-toggle');
        await page.click('.mode-btn[data-mode="sprint"]');
        await page.click('#options-toggle');
        await page.click('#start-btn');
        await page.clock.runFor(3500);
        for (let i = 0; i < 10; i++) await answer(page, { q: '#question-display', input: '#answer-input' });
        await page.waitForSelector('#screen-results.active');
        await page.clock.runFor(2500);
        await check(page, 'results', vp);
        await page.click('#menu-btn');

        // duel: searching, countdown, active (long names), result
        await page.click('#duel-btn');
        await page.waitForSelector('#duel-searching:not(.hidden)');
        await check(page, 'duel-search', vp);
        await page.clock.runFor(2000);
        await check(page, 'duel-countdown', vp);
        for (let i = 0; i < 80 && !(await page.isVisible('#duel-active')); i++) await page.clock.runFor(100);
        await page.evaluate(n => {
            for (const id of ['duel-my-name', 'duel-opp-name', 'dr-my-name', 'dr-opp-name']) document.getElementById(id).textContent = n;
        }, LONG_NAME);
        await check(page, 'duel-active', vp);
        await page.clock.runFor(61_000);
        await page.waitForSelector('#duel-result:not(.hidden)');
        await check(page, 'duel-result', vp);

        await context.close();
    });

    test(`no horizontal scroll at ${w}x${h}: Impressum and Datenschutz`, async () => {
        const { page, context } = await openApp(browser, { viewport: { width: w, height: h } });
        for (const p of ['impressum', 'datenschutz']) {
            await page.goto(`${server.url}/${p}.html`);
            await check(page, p, vp);
        }
        await context.close();
    });
}
