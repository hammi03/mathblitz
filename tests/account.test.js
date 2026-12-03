// Account flows in the browser against a fake Supabase inside the test (helpers.signedIn /
// fakeSupabase): deletion, sign-in and sign-up messages, usernames and reporting.
// These are mock tests: they prove what the app does with the server's answers, not that
// the live Supabase project answers that way (see sql.test.js and docs/QA_CHECKLIST.md).
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { startServer, openApp, signedIn, fakeSupabase, failRpc, hangRpc } = require('./helpers');

let server, browser;
test.before(async () => { server = await startServer(); browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); await server?.close(); });

const LEADERS = () => [
    { username: 'tester',  score: 300, elapsed_seconds: 60, correct: 20, wrong: 0, best_streak: 20 },
    { username: 'someone', score: 200, elapsed_seconds: 60, correct: 15, wrong: 1, best_streak: 9 },
];

// signed = signedIn() options, backend = a guest with a reachable fake backend,
// clock = install a fake clock (for timeouts)
async function open({ signed, backend, init, clock } = {}) {
    const app = await openApp(browser);
    if (signed) await signedIn(app, signed);
    if (backend) await fakeSupabase(app, backend);
    if (init) await app.page.addInitScript(init);
    if (clock) await app.page.clock.install({ time: new Date('2026-11-20T12:00:00Z') });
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

test('A-04 WP3.3 deletion without an answer: signed out on this device, the message says it may be deleted', async () => {
    const { page, context } = await open({ clock: true, signed: { rpc: { delete_account: hangRpc } } });
    await page.click('#account-btn');
    await page.click('#profile-delete-btn');
    await page.click('#app-dialog-secondary');
    await page.clock.runFor(8500);
    assert.match(await toastText(page), /may already be deleted/);
    await page.waitForSelector('#user-guest:not(.hidden)');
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

// ── Sign-in, sign-up and sign-out when something goes wrong (WP3.7) ─────────

const authError = (status, code, msg) => ({ __status: status, body: { code, error_code: code, msg, message: msg } });

async function signInWith(page, pass = 'longenough1') {
    await page.click('#sign-in-menu-btn');
    await page.fill('#signin-email', 'player@example.test');
    await page.fill('#signin-password', pass);
    await page.click('#signin-btn');
}
const signinError = page => page.waitForFunction(() => document.getElementById('signin-error').textContent !== '')
    .then(() => page.textContent('#signin-error'));

test('A-20 WP3.7 wrong email or password: a plain message, not the server text', async () => {
    const { page, context } = await open({ backend: { auth: {
        token: () => authError(400, 'invalid_credentials', 'Invalid login credentials') } } });
    await signInWith(page);
    assert.equal(await signinError(page), 'Wrong email or password.');
    await context.close();
});

test('A-21 WP3.7 sign-in without a connection says so', async () => {
    const { page, context } = await open();                            // *.supabase.co blocked
    await signInWith(page);
    assert.equal(await signinError(page), "Couldn't reach the server. Check your connection and try again.");
    await context.close();
});

test('A-22 WP3.7 sign-in that gets no answer stops waiting and says so', async () => {
    const { page, context } = await open({ clock: true, backend: { auth: { token: hangRpc } } });
    await signInWith(page);
    await page.clock.runFor(9000);
    assert.equal(await signinError(page), "Couldn't reach the server. Check your connection and try again.");
    assert.equal(await page.isEnabled('#signin-btn'), true, 'the button works again');
    await context.close();
});

test('A-23 WP3.7 sign-up asks for at least 8 characters, like setting a new password', async () => {
    const { page, context, log } = await open();
    await page.click('#sign-in-menu-btn');
    await page.click('[data-tab="signup"]');
    await page.fill('#signup-username', 'fresh_player');
    await page.fill('#signup-email', 'new@example.test');
    await page.fill('#signup-password', 'seven77');
    await page.click('#signup-btn');
    await page.waitForFunction(() => document.getElementById('signup-error').textContent !== '');
    assert.equal(await page.textContent('#signup-error'), 'Please choose a longer password (at least 8 characters).');
    assert.deepEqual(log.supabase.filter(u => /rpc|signup/.test(u)), [], 'nothing is sent');
    await context.close();
});

for (const [id, label, logout] of [['A-24', 'the server fails', () => failRpc(503)], ['A-25', 'there is no answer', hangRpc]]) {
    test(`${id} WP3.7 sign-out when ${label}: signed out on this device anyway`, async () => {
        const { page, context, log } = await open({ clock: true, signed: { auth: { logout } } });
        await page.click('#sign-out-btn');
        await page.clock.runFor(9000);
        await page.waitForSelector('#user-guest:not(.hidden)');
        assert.equal(await page.evaluate(() => Object.keys(localStorage).some(k => k.endsWith('-auth-token'))), false);
        assert.deepEqual(log.errors.filter(e => !/^Failed to load resource/.test(e)), [], 'no script error');
        await context.close();
    });
}

test('A-26 WP4.6 sign-out shows that it is working and cannot be pressed twice', async () => {
    const { page, context } = await open({ clock: true, signed: { auth: { logout: hangRpc } } });
    await page.click('#sign-out-btn');
    assert.equal(await page.textContent('#sign-out-btn'), 'Signing out…');
    assert.equal(await page.isDisabled('#sign-out-btn'), true);
    await page.clock.runFor(9000);
    await page.waitForSelector('#user-guest:not(.hidden)');
    assert.equal(await page.textContent('#sign-out-btn'), 'Sign out');
    assert.equal(await page.isDisabled('#sign-out-btn'), false);
    await context.close();
});
