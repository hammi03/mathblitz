// WP4.6 screenshot set for the owner's design acceptance (E8).
// Usage (from tests/): node acceptance-shots.js  ->  tests/screenshots/acceptance/<w>x<h>/NN-name.png
// Phones with touch (so the number pad shows), retina scale, fake clock, Supabase faked locally
// (nothing leaves the machine). Re-run after design changes and compare.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { startServer, openApp, signedIn, answer } = require('./helpers');

const OUT = path.join(__dirname, 'screenshots', 'acceptance');
// Default: two phones. VP=320x568 or VP=1440x900 for one other size (widths over 800 are a desktop: mouse, no touch)
const VIEWPORTS = process.env.VP ? [process.env.VP.split('x').map(Number)] : [[390, 844], [360, 640]];

const BOARD = [
    ['mira_k', 1840, 14], ['tester', 1610, 11], ['numbercrunch', 1530, 9], ['Lukas_7', 1290, 8],
    ['quickmath', 1180, 7], ['ada', 990, 6], ['player_3f9a21c0', 760, 4], ['jo', 420, 3],
].map(([username, score, best_streak]) => ({ username, score, best_streak, correct: Math.round(score / 20), wrong: 2, elapsed_seconds: 60 }));

async function phone(browser, [w, h], init) {
    const phoneSize = w <= 800;
    const app = await openApp(browser, { viewport: { width: w, height: h }, isMobile: phoneSize, hasTouch: phoneSize, deviceScaleFactor: phoneSize ? 2 : 1 });
    if (init) await init(app);
    await app.page.clock.install({ time: new Date('2026-12-03T12:00:00Z') });
    return app;
}

async function open(app, url) {
    await app.page.goto(url);
    await app.page.waitForSelector('#start-btn');
    await app.page.evaluate(() => document.fonts.ready);
}

async function chooseMode(page, mode) {
    await page.click('#options-toggle');
    await page.click(`.mode-btn[data-mode="${mode}"]`);
    await page.click('#options-toggle');
}

// One key the way a player presses it: the number pad on a phone, the keyboard on a desktop
async function key(page, k) {
    if (await page.isVisible(`#screen-game .numpad .key[data-key="${k}"]`)) await page.tap(`#screen-game .numpad .key[data-key="${k}"]`);
    else await page.keyboard.press(k === 'enter' ? 'Enter' : k);
}

async function startRound(page) {
    await page.click('#start-btn');
    await page.clock.runFor(3500);
    await page.waitForSelector('#screen-game.active');
}

(async () => {
    const server  = await startServer();
    const browser = await chromium.launch();
    try {
        for (const vp of VIEWPORTS) {
            const dir = path.join(OUT, `${vp[0]}x${vp[1]}`);
            fs.rmSync(dir, { recursive: true, force: true });
            fs.mkdirSync(dir, { recursive: true });
            let n = 0;
            const shot = async (page, name) => {
                await page.evaluate(() => document.fonts.ready);
                const file = `${String(++n).padStart(2, '0')}-${name}.png`;
                await page.screenshot({ path: path.join(dir, file) });
                console.log(`${vp.join('x')} ${file}`);
            };

            // ── Guest: menu, game states, results ──
            let app = await phone(browser, vp, a => a.page.addInitScript(() => {
                localStorage.setItem('quantquiz_best_sprint_easy', '99');
            }));
            let { page } = app;
            await open(app, server.url + '/');
            await shot(page, 'menu-guest');
            await page.click('#options-toggle');
            await page.waitForTimeout(350);           // the chevron turns in 0.2 s (real time, not the fake clock)
            await shot(page, 'menu-options');
            await page.click('#options-toggle');

            await startRound(page);
            await shot(page, 'game-start');
            for (let i = 0; i < 4; i++) await answer(page);
            const [a, b] = (await page.textContent('#question-display')).split('×').map(x => parseInt(x, 10));
            for (const d of String(a * b).slice(0, -1)) await key(page, d);
            await shot(page, 'game-combo-typing');
            for (const d of String(a * b).slice(-1)) await key(page, d);
            await key(page, 'enter');
            await shot(page, 'game-correct');
            await page.clock.runFor(800);
            await key(page, '1');
            await key(page, 'enter');
            await page.waitForTimeout(120);   // mid-shake
            await shot(page, 'game-wrong');
            await page.clock.runFor(800);
            await page.click('#quit-btn');
            await page.waitForSelector('#app-dialog.active, .app-dialog.active, [role="alertdialog"]', { timeout: 2000 }).catch(() => {});
            await shot(page, 'game-leave-dialog');
            if (await page.isVisible('#app-dialog-secondary')) await page.click('#app-dialog-secondary');
            await page.waitForSelector('#screen-menu.active');

            await chooseMode(page, 'sprint');
            await startRound(page);
            for (let i = 0; i < 9; i++) await answer(page);
            const [c, d] = (await page.textContent('#question-display')).split('×').map(x => parseInt(x, 10));
            for (const k of String(c * d)) await key(page, k);
            await key(page, 'enter');
            await page.waitForSelector('#screen-results.active');
            console.log(`${vp.join('x')} results open at scrollY ${await page.evaluate(() => scrollY)}`);
            await page.clock.runFor(450);
            await page.waitForTimeout(250);   // confetti in flight
            await shot(page, 'results-new-best');
            await page.clock.runFor(2500);
            await page.waitForFunction(() => document.getElementById('res-hero').getAnimations().length === 0);
            await shot(page, 'results-new-best-settled');
            await page.click('#menu-btn');

            await chooseMode(page, 'classic');
            await page.click('#history-btn');
            await shot(page, 'history');
            await page.click('.history-toggle');
            await shot(page, 'history-expanded');
            await page.click('#history-back');

            await page.click('#sign-in-menu-btn');
            await page.waitForSelector('#auth-modal.active');
            await shot(page, 'sign-in');
            await page.click('#auth-close');

            await page.evaluate(() => UI.toast('Your account has been deleted.'));
            await page.clock.runFor(300);
            await page.waitForTimeout(300);
            await shot(page, 'toast');
            await page.clock.runFor(6000);
            await page.waitForFunction(() => !document.getElementById('toast').classList.contains('show'));
            await page.waitForTimeout(300);   // fade-out runs on real time

            // Bot duel
            await page.click('#duel-btn');
            await page.waitForSelector('#duel-searching:not(.hidden)');
            await shot(page, 'duel-search');
            await page.clock.runFor(2000);
            await shot(page, 'duel-countdown');
            for (let i = 0; i < 80 && !(await page.isVisible('#duel-active')); i++) await page.clock.runFor(100);
            for (let i = 0; i < 3; i++) await answer(page, { q: '#duel-question', input: '#duel-input' });
            await shot(page, 'duel-active');
            await page.clock.runFor(61_000);
            await page.waitForSelector('#duel-result:not(.hidden)');
            await page.waitForTimeout(600);
            await shot(page, 'duel-result');
            await app.context.close();

            // ── Signed in (local fake backend): menu with rank, leaderboard, profile, rank-up, daily ──
            app = await phone(browser, vp, a => signedIn(a, {
                profile: { username: 'tester', total_xp: 2640, current_streak: 6, longest_streak: 12 },
                rpc: { get_leaderboard: () => BOARD, get_daily_leaderboard: () => BOARD.slice(0, 5) },
            }));
            ({ page } = app);
            await open(app, server.url + '/');
            await page.clock.runFor(1500);
            await shot(page, 'menu-signed-in');
            await page.click('#leaderboard-btn');
            await page.clock.runFor(1000);
            await page.waitForTimeout(300);
            await shot(page, 'leaderboard');
            if (await page.isVisible('#lb-back')) await page.click('#lb-back');
            await page.click('#account-btn');
            await page.clock.runFor(800);
            await page.waitForTimeout(300);
            await shot(page, 'profile');
            await page.keyboard.press('Escape');
            await page.evaluate(() => UI.showRankUp({ icon: '🥈', name: 'Silver I' }, { icon: '🥈', name: 'Silver II' }));
            await page.waitForTimeout(700);
            await shot(page, 'rank-up');
            await app.context.close();

            // ── Practice daily (guest, no server) ──
            app = await phone(browser, vp);
            ({ page } = app);
            await open(app, server.url + '/');
            await page.click('#daily-mode-btn');
            await page.clock.runFor(3500);
            await page.waitForSelector('#screen-game.active');
            for (let i = 0; i < 20; i++) await answer(page, { wrong: [4, 13].includes(i) });
            await page.waitForSelector('#screen-results.active');
            await page.clock.runFor(2500);
            await page.waitForTimeout(1000);
            await shot(page, 'results-daily');
            await app.context.close();
        }
    } finally {
        await browser.close();
        await server.close();
    }
})();
