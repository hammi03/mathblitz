// Account flows in the browser against a fake Supabase inside the test (helpers.signedIn /
// fakeSupabase): deletion, sign-in and sign-up messages, usernames and reporting.
// These are mock tests: they prove what the app does with the server's answers, not that
// the live Supabase project answers that way (see sql.test.js and docs/QA_CHECKLIST.md).
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { startServer, openApp, signedIn, failRpc } = require('./helpers');

let server, browser;
test.before(async () => { server = await startServer(); browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); await server?.close(); });

const LEADERS = () => [
    { username: 'tester',  score: 300, elapsed_seconds: 60, correct: 20, wrong: 0, best_streak: 20 },
    { username: 'someone', score: 200, elapsed_seconds: 60, correct: 15, wrong: 1, best_streak: 9 },
];

async function open({ signed, init } = {}) {
    const app = await openApp(browser);
    if (signed) await signedIn(app, signed);
    if (init) await app.page.addInitScript(init);
    await app.page.goto(server.url + '/');
    await app.page.waitForSelector('#start-btn');
    if (signed) await app.page.waitForSelector('#user-loggedin:not(.hidden)');
    return app;
}

const toastText = page => page.waitForSelector('#toast.show').then(() => page.textContent('#toast'));

// ── Account deletion (WP3.3) ────────────────────────────────────────────────

test('A-01 WP3.3 own account: delete after a confirmation; the app is signed out afterwards', async () => {
    const { page, context, log } = await open({ signed: { rpc: { delete_account: () => null } } });
    await page.click('#account-btn');
    await page.waitForSelector('#profile-modal.active');
    assert.equal(await page.isVisible('#profile-delete-btn'), true);
    await page.click('#profile-delete-btn');
    await page.waitForSelector('#app-dialog.active');
    assert.match(await page.textContent('#app-dialog-body'), /cannot be undone/);
    assert.equal(await page.textContent('#app-dialog-primary'), 'Keep my account', 'the safe choice is the main button');
    await page.click('#app-dialog-primary');
    assert.deepEqual(log.rpc, [], 'keeping the account calls nothing');

    await page.click('#account-btn');
    await page.click('#profile-delete-btn');
    await page.click('#app-dialog-secondary');
    assert.match(await toastText(page), /Your account has been deleted/);
    assert.deepEqual(log.rpc.map(c => c.name), ['delete_account']);
    await page.waitForSelector('#user-guest:not(.hidden)');
    assert.equal(await page.evaluate(() => Object.keys(localStorage).some(k => k.endsWith('-auth-token'))), false,
        'no session left on the device');
    await context.close();
});

test('A-02 WP3.3 deletion fails (no connection): a clear message, still signed in', async () => {
    const { page, context } = await open({ signed: { rpc: { delete_account: () => failRpc(503) } } });
    await page.click('#account-btn');
    await page.click('#profile-delete-btn');
    await page.click('#app-dialog-secondary');
    assert.match(await toastText(page), /Couldn't delete your account/);
    assert.equal(await page.isVisible('#user-loggedin'), true);
    await context.close();
});

test('A-03 WP3.3 another player\'s profile has no delete button', async () => {
    const { page, context } = await open({ signed: { rpc: { get_leaderboard: LEADERS } } });
    await page.click('#leaderboard-btn');
    await page.click('.lb-name-link[data-username="someone"]');
    await page.waitForSelector('#profile-modal.active');
    assert.equal(await page.isVisible('#profile-delete-btn'), false);
    await context.close();
});

// ── Usernames (WP3.5) ───────────────────────────────────────────────────────

async function signUpWith(page, username) {
    await page.click('#sign-in-menu-btn');
    await page.click('[data-tab="signup"]');
    await page.fill('#signup-username', username);
    await page.fill('#signup-email', 'new@example.test');
    await page.fill('#signup-password', 'longenough1');
    await page.click('#signup-btn');
}

test('A-10 WP3.5 sign-up with an offensive or official-looking name: a clear message, nothing is sent', async () => {
    const { page, context, log } = await open();
    await signUpWith(page, 'Admin_Team');
    await page.waitForFunction(() => document.getElementById('signup-error').textContent !== '');
    assert.equal(await page.textContent('#signup-error'), "That username isn't allowed. Please choose another.");
    assert.deepEqual(log.supabase.filter(u => /rpc|signup/.test(u)), [], 'not even the availability check goes out');
    await context.close();
});

test('A-11 WP3.5 another player\'s profile has "Report this name" (mail with the name); your own has not', async () => {
    const { page, context } = await open({ signed: { rpc: { get_leaderboard: LEADERS } } });
    await page.click('#leaderboard-btn');
    await page.click('.lb-name-link[data-username="someone"]');
    await page.waitForSelector('#profile-modal.active');
    assert.equal(await page.isVisible('#profile-report-link'), true);
    const href = await page.getAttribute('#profile-report-link', 'href');
    assert.match(href, /^mailto:[^?]+@[^?]+\?subject=/);
    assert.match(decodeURIComponent(href), /Report username: someone/);
    await page.click('#profile-close-btn');
    await page.click('#lb-back');
    await page.click('#account-btn');
    await page.waitForSelector('#profile-modal.active');
    assert.equal(await page.isVisible('#profile-report-link'), false);
    await context.close();
});
