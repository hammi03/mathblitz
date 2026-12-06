// Sprint 5 (WP5.2–5.4): the web app inside the Capacitor app. The native bridge is faked in
// the page (window.Capacitor with nativePromise/addListener, as Capacitor injects it), so every
// plugin call is recorded and every native event can be fired. Real devices: NOT RUN here.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { ROOT, startServer, openApp, fakeSupabase, signedIn, hangRpc, answer, loadModule } = require('./helpers');

let server, browser;
test.before(async () => { server = await startServer(); browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); await server?.close(); });

// Runs in the page before its scripts, like Capacitor's native bridge
function fakeBridge({ prefs = {}, launchUrl = null, shareCancel = false } = {}) {
    window.__native = { calls: [], listeners: {}, prefs: { ...prefs }, launchUrl, shareCancel, swRegistered: 0, vibrated: 0 };
    const n = window.__native;
    window.Capacitor = {
        isNativePlatform: () => true,
        getPlatform: () => 'android',
        nativePromise(plugin, method, options = {}) {
            n.calls.push({ plugin, method, options: JSON.parse(JSON.stringify(options)) });
            if (plugin === 'Preferences' && method === 'get') return Promise.resolve({ value: n.prefs[options.key] ?? null });
            if (plugin === 'Preferences' && method === 'set') { n.prefs[options.key] = options.value; return Promise.resolve(); }
            if (plugin === 'Filesystem' && method === 'writeFile') return Promise.resolve({ uri: 'file:///data/cache/' + options.path });
            if (plugin === 'App' && method === 'getLaunchUrl') return Promise.resolve(n.launchUrl ? { url: n.launchUrl } : undefined);
            if (plugin === 'Share' && method === 'share' && n.shareCancel) return Promise.reject(new Error('Share canceled'));
            return Promise.resolve({});
        },
        addListener(plugin, event, fn) {
            (n.listeners[`${plugin}.${event}`] ||= []).push(fn);
            return { remove: async () => {} };
        },
    };
    window.__fire = (key, data) => (n.listeners[key] || []).forEach(fn => fn(data));
    navigator.vibrate = () => { n.vibrated++; return true; };
    // Counts service worker registrations (the page must not register one in the app)
    if (navigator.serviceWorker) {
        navigator.serviceWorker.register = () => { n.swRegistered++; return Promise.reject(new Error('test')); };
    }
}

async function app(opts = {}, { supabase = false } = {}) {
    const a = await openApp(browser);
    if (supabase) await fakeSupabase(a);
    await a.page.addInitScript(fakeBridge, opts);
    await a.page.clock.install({ time: new Date('2026-11-20T12:00:00Z') });
    await a.page.goto(server.url + '/');
    await a.page.waitForSelector('#start-btn');
    return a;
}

const calls = (page, plugin, method) => page.evaluate(([p, m]) =>
    window.__native.calls.filter(c => c.plugin === p && (!m || c.method === m)), [plugin, method]);
const fire = (page, key, data) => page.evaluate(([k, d]) => window.__fire(k, d), [key, data]);
const activeScreen = page => page.evaluate(() => document.querySelector('.screen.active')?.id);

async function startClassic(page) {
    await page.click('#start-btn');
    await page.clock.runFor(3500);
    await page.waitForSelector('#screen-game.active');
}

async function playSprint(page) {
    await page.click('#options-toggle');
    await page.click('.mode-btn[data-mode="sprint"]');
    await startClassic(page);
    for (let i = 0; i < 10; i++) await answer(page);
    await page.waitForSelector('#screen-results.active');
}

// ── WP5.3 haptics: unit ─────────────────────────────────────────────────────

test('WP5.3 vibration patterns become taps at the same moments, stronger for longer buzzes', () => {
    const Platform = loadModule('platform.js', 'Platform', { window: {}, document: {}, navigator: {}, localStorage: {} });
    const plain = x => JSON.parse(JSON.stringify(x));
    assert.deepEqual(plain(Platform.tapsFor(15)), [{ at: 0, style: 'LIGHT' }]);
    assert.deepEqual(plain(Platform.tapsFor(35)), [{ at: 0, style: 'MEDIUM' }]);
    assert.deepEqual(plain(Platform.tapsFor([25, 40, 25])), [{ at: 0, style: 'MEDIUM' }, { at: 65, style: 'MEDIUM' }]);
    assert.deepEqual(plain(Platform.tapsFor([90, 50, 110])), [{ at: 0, style: 'HEAVY' }, { at: 140, style: 'HEAVY' }]);
    assert.equal(Platform.native, false, 'no bridge, no app');
});

test('WP5.3 on the website vibrate is navigator.vibrate and nothing native is called', () => {
    const buzzed = [];
    const Platform = loadModule('platform.js', 'Platform', {
        window: {}, document: {}, localStorage: {}, NATIVE_APP: false,
        navigator: { vibrate: p => buzzed.push(p) },
    });
    Platform.vibrate([25, 40, 25]);
    assert.deepEqual(JSON.parse(JSON.stringify(buzzed)), [[25, 40, 25]]);
});

// A Platform with a fake document and, if wanted, a fake bridge (for the unit tests below)
function unitPlatform({ native = false, navigator = {} } = {}) {
    const docListeners = {}, appListeners = {}, calls = [];
    const doc = {
        hidden: false,
        addEventListener: (type, fn) => (docListeners[type] ||= []).push(fn),
    };
    const window = native ? { Capacitor: {
        nativePromise: (plugin, method, options) => { calls.push(`${plugin}.${method}`); return Promise.resolve(undefined); },
        addListener: (plugin, event, fn) => (appListeners[`${plugin}.${event}`] ||= []).push(fn),
    } } : {};
    const Platform = loadModule('platform.js', 'Platform', {
        window, document: doc, navigator, localStorage: {}, sessionStorage: {}, NATIVE_APP: native,
    });
    const visibility = hidden => { doc.hidden = hidden; (docListeners.visibilitychange || []).forEach(fn => fn()); };
    const appState = isActive => (appListeners['App.appStateChange'] || []).forEach(fn => fn({ isActive }));
    return { Platform, visibility, appState, calls };
}

test('WP5.3 onBackground fires once per time in the background, whichever signal comes first, and again next time', () => {
    const { Platform, visibility, appState } = unitPlatform({ native: true });
    let n = 0;
    Platform.onBackground(() => n++);
    appState(false);
    visibility(true);              // the same trip to the background
    assert.equal(n, 1);
    visibility(false);
    appState(true);
    appState(false);               // the next trip
    assert.equal(n, 2);
    appState(true);
    visibility(true);              // the website's only signal works alone as well
    assert.equal(n, 3);
});

test('WP5.3 web fallbacks: share uses the browser, no share means unavailable, nothing native is called', async () => {
    const shared = [];
    const file = { name: 'card.png' };
    const web = unitPlatform({ navigator: {
        canShare: () => false,                                  // no files: the text alone
        share: async data => { shared.push(Object.keys(data).sort().join()); },
    } });
    assert.equal(await web.Platform.share({ text: 'hi', file }), 'shared');
    assert.deepEqual(shared, ['text']);

    const aborting = unitPlatform({ navigator: { share: async () => { const e = new Error('x'); e.name = 'AbortError'; throw e; } } });
    assert.equal(await aborting.Platform.share({ text: 'hi' }), 'cancelled');

    const none = unitPlatform();
    assert.equal(await none.Platform.share({ text: 'hi' }), 'unavailable');
    let linked = 0;
    none.Platform.onAppLink(() => linked++);
    await none.Platform.backup();
    assert.equal(await none.Platform.restore(), 0);
    await none.Platform.minimize();
    assert.equal(linked, 0);
    assert.deepEqual(none.calls, []);
});

test('WP5.7 the native start screen and icon colours are the --bg token (review C8)', () => {
    const css = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
    const bg = /:root\s*\{[^}]*--bg:\s*(#[0-9a-fA-F]{6})/.exec(css)[1].toUpperCase();
    const read = f => fs.readFileSync(path.join(ROOT, 'mobile', f), 'utf8');
    assert.equal(JSON.parse(read('capacitor.config.json')).plugins.SplashScreen.backgroundColor.toUpperCase(), bg);
    const styles = /windowSplashScreenBackground">(#[0-9a-fA-F]{6})</.exec(read('android/app/src/main/res/values/styles.xml'))[1];
    assert.equal(styles.toUpperCase(), bg);
    const assets = JSON.parse(read('package.json')).scripts.assets;
    const colours = assets.match(/#[0-9a-fA-F]{6}/g);
    assert.equal(colours.length, 4);
    assert.ok(colours.every(c => c.toUpperCase() === bg), assets);
});

test('WP5.1 the iOS Swift package uses forward slashes, also when synced on Windows (review)', () => {
    // A backslash path is an invalid escape in Swift: Xcode on a Mac could not resolve the plugins
    const swift = fs.readFileSync(path.join(ROOT, 'mobile/ios/App/CapApp-SPM/Package.swift'), 'utf8');
    const paths = [...swift.matchAll(/path:\s*"([^"]+)"/g)].map(m => m[1]);
    assert.ok(paths.length >= 7, 'one local package per plugin');
    assert.deepEqual(paths.filter(p => p.includes('\\')), []);
});

test('WP5.6 iOS pins a Capacitor version that exists as a Swift package (Codemagic build)', () => {
    // cap sync pins capacitor-swift-pm to exactly the installed @capacitor/ios version. Not every
    // npm release has a tag there: 8.3.8 has none (checked with git ls-remote, 2026-12-06), and
    // Xcode then cannot resolve the packages. The core packages move together.
    const NO_SWIFT_TAG = ['8.3.8'];
    const deps = JSON.parse(fs.readFileSync(path.join(ROOT, 'mobile/package.json'), 'utf8')).dependencies;
    const devDeps = JSON.parse(fs.readFileSync(path.join(ROOT, 'mobile/package.json'), 'utf8')).devDependencies;
    const ios = deps['@capacitor/ios'];
    assert.deepEqual([deps['@capacitor/core'], deps['@capacitor/android'], devDeps['@capacitor/cli']], [ios, ios, ios]);
    assert.ok(!NO_SWIFT_TAG.includes(ios), `capacitor-swift-pm has no tag ${ios}`);
    const swift = fs.readFileSync(path.join(ROOT, 'mobile/ios/App/CapApp-SPM/Package.swift'), 'utf8');
    assert.match(swift, new RegExp(`capacitor-swift-pm\\.git", exact: "${ios.replace(/\./g, '\\.')}"`));
});

// ── WP5.2 nothing from the web in the app ───────────────────────────────────

test('WP5.2 the app loads only its own files: no analytics, no service worker, no socket.io, no CDN', async () => {
    const { page, context, log } = await app();
    await playSprint(page);
    const stray = [...log.origins].filter(o => o !== server.url && !/\.supabase\.co$/.test(new URL(o).hostname));
    assert.deepEqual(stray, []);
    assert.equal(await page.evaluate(() => document.querySelector('script[src*="_vercel"]')), null, 'no analytics script');
    assert.equal(await page.evaluate(() => document.querySelector('script[src*="socket.io"]')), null, 'no socket.io');
    assert.equal(await page.evaluate(() => window.__native.swRegistered), 0, 'no service worker');
    await context.close();
});

test('WP5.2 counter-check on the website: analytics script and service worker are still there', async () => {
    const { page, context } = await openApp(browser);
    await page.addInitScript(() => {
        window.__sw = 0;
        if (navigator.serviceWorker) navigator.serviceWorker.register = () => { window.__sw++; return Promise.reject(new Error('test')); };
    });
    await page.goto(server.url + '/');
    await page.waitForSelector('#start-btn');
    assert.ok(await page.evaluate(() => !!document.querySelector('script[src="/_vercel/insights/script.js"]')));
    assert.equal(await page.evaluate(() => window.__sw), 1);
    await context.close();
});

test('WP5.2 index.html loads no script from another origin', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const external = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m => m[1]).filter(src => /^(https?:)?\/\//.test(src));
    assert.deepEqual(external, []);
});

// ── WP5.3 haptics, share, background, back button, backup ──────────────────

test('WP5.3 a correct answer taps the phone (Haptics.impact), not navigator.vibrate', async () => {
    const { page, context } = await app();
    await startClassic(page);
    const before = (await calls(page, 'Haptics', 'impact')).length;   // the countdown taps as well
    await answer(page);
    const taps = (await calls(page, 'Haptics', 'impact')).slice(before);
    assert.ok(taps.length >= 1, 'no haptic tap');
    assert.equal(taps[0].options.style, 'MEDIUM', 'the 35 ms buzz of a correct answer');
    assert.equal(await page.evaluate(() => window.__native.vibrated), 0, 'navigator.vibrate is not used in the app');
    await context.close();
});

test('WP5.3 share in the app: the card goes to the cache and out with the text through the share sheet', async () => {
    const { page, context } = await app();
    await playSprint(page);
    await page.waitForTimeout(1500);   // real time for the canvas render
    await page.click('#share-btn');
    await page.waitForFunction(() => window.__native.calls.some(c => c.plugin === 'Share'));
    const [written] = await calls(page, 'Filesystem', 'writeFile');
    assert.equal(written.options.directory, 'CACHE');
    assert.equal(written.options.path, 'quantquiz-result.png');
    assert.ok(written.options.data.length > 1000, 'the PNG as base64');
    const [shared] = await calls(page, 'Share', 'share');
    assert.deepEqual(shared.options.files, ['file:///data/cache/quantquiz-result.png']);
    assert.match(shared.options.text, /Beat me: /);
    await context.close();
});

test('WP5.3 closing the share sheet in the app copies nothing', async () => {
    const { page, context } = await app({ shareCancel: true });
    await playSprint(page);
    await page.evaluate(() => { window.__copied = 0; navigator.clipboard.writeText = async () => { window.__copied++; }; });
    await page.click('#share-btn');
    await page.waitForFunction(() => window.__native.calls.some(c => c.plugin === 'Share'));
    await page.clock.runFor(300);
    assert.equal(await page.evaluate(() => window.__copied), 0);
    assert.doesNotMatch(await page.textContent('#share-btn'), /Copied/);
    await context.close();
});

test('WP5.3 the app going to the background opens the leave dialog of a practice round (clock stops)', async () => {
    const { page, context } = await app();
    await startClassic(page);
    await fire(page, 'App.appStateChange', { isActive: false });
    await page.waitForSelector('#app-dialog.active');
    const left = await page.textContent('#timer-display');
    await page.clock.runFor(5000);
    assert.equal(await page.textContent('#timer-display'), left, 'the clock stands behind the dialog');
    // "Once per trip to the background" is a unit test above (review S4a: one dialog element
    // cannot show a second dialog, so a count here could never fail)
    await context.close();
});

test('WP5.3 Android back: dialog closes first, a round asks before leaving, other screens go to the menu, the menu minimises', async () => {
    const { page, context } = await app();
    // menu → app to the background
    await fire(page, 'App.backButton', { canGoBack: false });
    assert.equal((await calls(page, 'App', 'minimizeApp')).length, 1);

    // leaderboard → menu
    await page.click('#leaderboard-btn');
    await page.waitForSelector('#screen-leaderboard.active');
    await fire(page, 'App.backButton', { canGoBack: true });
    await page.waitForSelector('#screen-menu.active');

    // running round → leave dialog; back again → the dialog closes and the round goes on
    await startClassic(page);
    await fire(page, 'App.backButton', { canGoBack: true });
    await page.waitForSelector('#app-dialog.active');
    await fire(page, 'App.backButton', { canGoBack: true });
    await page.waitForSelector('#app-dialog:not(.active)', { state: 'attached' });
    assert.equal(await activeScreen(page), 'screen-game');
    assert.equal((await calls(page, 'App', 'minimizeApp')).length, 1, 'not minimised from a round');
    await context.close();
});

test('WP5.3 Android back while a ranked round loads its problems never hides the round behind the menu (spec §3)', async () => {
    // Review M1: back in the "Loading problems…" phase used up the history entry, and the next
    // back fell through to the menu while the (practice) round kept running behind it
    const a = await openApp(browser);
    await signedIn(a, { rpc: { start_game: hangRpc } });
    await a.page.addInitScript(fakeBridge, {});
    await a.page.clock.install({ time: new Date('2026-11-20T12:00:00Z') });
    await a.page.goto(server.url + '/');
    await a.page.waitForSelector('#start-btn');
    const { page, context } = a;
    await page.waitForFunction(() => !document.getElementById('sign-in-menu-btn')?.offsetParent);   // signed in
    await startClassic(page);                       // countdown over, start_game does not answer
    await fire(page, 'App.backButton', { canGoBack: true });
    await page.clock.runFor(300);
    assert.equal(await activeScreen(page), 'screen-game', 'still on the round while it loads');
    await page.clock.runFor(9000);                  // 8 s timeout: the round runs as practice
    await page.waitForFunction(() => /\d/.test(document.getElementById('question-display').textContent));
    await fire(page, 'App.backButton', { canGoBack: true });
    await page.clock.runFor(300);
    assert.equal(await activeScreen(page), 'screen-game', 'the round, not the menu');
    assert.equal(await page.locator('#app-dialog.active').count(), 1, 'the leave dialog asks first');
    await context.close();
});

test('WP5.3 Android back in a bot duel asks before giving up; on the history it leads to the menu', async () => {
    const { page, context } = await app();
    await page.click('#history-btn');
    await page.waitForSelector('#screen-history.active');
    await fire(page, 'App.backButton', { canGoBack: true });
    await page.waitForSelector('#screen-menu.active');

    await page.click('#duel-btn');
    for (let i = 0; i < 100 && !(await page.isVisible('#duel-active')); i++) await page.clock.runFor(100);
    await page.clock.runFor(2000);
    await fire(page, 'App.backButton', { canGoBack: true });
    await page.waitForSelector('#app-dialog.active');
    assert.match(await page.textContent('#app-dialog-title'), /Give up this duel\?/);
    await fire(page, 'App.backButton', { canGoBack: true });          // closes the dialog: the duel goes on
    await page.waitForSelector('#app-dialog:not(.active)', { state: 'attached' });
    assert.equal(await activeScreen(page), 'screen-duel');
    assert.equal(await page.isVisible('#duel-active'), true);
    await context.close();
});

test('WP5.3 results: Android back leads to the menu', async () => {
    const { page, context } = await app();
    await playSprint(page);
    await fire(page, 'App.backButton', { canGoBack: true });
    await page.waitForSelector('#screen-menu.active');
    await context.close();
});

test('WP5.3 the local data comes back from the native backup if the WebView lost it, without overwriting newer values', async () => {
    const backup = JSON.stringify({
        quantquiz_best_classic_easy_60s: '420',
        quantquiz_sound: 'off',
        'sb-other-key': 'not ours',
    });
    const { page, context } = await app({ prefs: { quantquiz_backup: backup } });
    assert.equal(await page.evaluate(() => localStorage.getItem('quantquiz_best_classic_easy_60s')), '420');
    assert.equal((await page.textContent('#best-display')).trim(), '420', 'restored before the menu was drawn');
    assert.equal(await page.evaluate(() => localStorage.getItem('sb-other-key')), null, 'only the game\'s own keys');
    // The restored mute switch counts from the first sound on (review S3)
    assert.equal(await page.evaluate(() => Sound.isEnabled()), false, 'sound stays off');
    assert.equal(await page.getAttribute('.sound-toggle', 'aria-pressed'), 'false');
    await context.close();

    // A value the WebView still has wins over the backup
    const b = await openApp(browser);
    await b.page.addInitScript(() => localStorage.setItem('quantquiz_best_classic_easy_60s', '500'));
    await b.page.addInitScript(fakeBridge, { prefs: { quantquiz_backup: backup } });
    await b.page.goto(server.url + '/');
    await b.page.waitForSelector('#start-btn');
    assert.equal((await b.page.textContent('#best-display')).trim(), '500');
    await b.context.close();
});

test('WP5.3 a backup that cannot be written back (storage full) does not stop the app from starting', async () => {
    // Review C3: Platform.ready() rejected, and App.init never ran
    const a = await openApp(browser);
    await a.page.addInitScript(() => {
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
            if (String(key).startsWith('quantquiz_')) throw new DOMException('full', 'QuotaExceededError');
            return set.call(this, key, value);
        };
    });
    await a.page.addInitScript(fakeBridge, { prefs: { quantquiz_backup: JSON.stringify({ quantquiz_best_classic_easy_60s: '420' }) } });
    await a.page.goto(server.url + '/');
    await a.page.waitForSelector('#start-btn');
    await a.page.waitForTimeout(500);
    // App.init ran: the numpads are built and the menu shows the play summary
    assert.ok(await a.page.locator('.numpad button').count() > 0, 'the app was initialised');
    await a.context.close();
});

test('WP5.4 a reset link without a connection says so, not "expired"', async () => {
    // Review C2: a timeout or network error while setting the session showed the expired message
    const a = await openApp(browser);
    await signedIn(a, { session: false, auth: { user: hangRpc } });
    await a.page.addInitScript(fakeBridge, {});
    await a.page.clock.install({ time: new Date('2026-11-20T12:00:00Z') });
    await a.page.goto(server.url + '/');
    await a.page.waitForSelector('#start-btn');
    await fire(a.page, 'App.appUrlOpen', { url: RESET_LINK });
    await a.page.clock.runFor(9000);   // the 8 s limit of every backend request (D-022)
    const toast = await a.page.textContent('#toast');
    assert.match(toast, /connection/i);
    assert.doesNotMatch(toast, /expired/i);
    await a.context.close();
});

test('WP5.3 after a round and when the app goes to the background the game data is backed up', async () => {
    const { page, context } = await app();
    await playSprint(page);
    const saved = await calls(page, 'Preferences', 'set');
    assert.ok(saved.length >= 1, 'backed up after the round');
    const data = JSON.parse(saved.at(-1).options.value);
    assert.ok(data.quantquiz_history, 'history in the backup');
    assert.ok(Object.keys(data).every(k => k.startsWith('quantquiz_')), 'only the game\'s own keys');
    await page.click('#menu-btn');
    await fire(page, 'App.appStateChange', { isActive: false });
    assert.equal((await calls(page, 'Preferences', 'set')).length, saved.length + 1);
    await context.close();
});

test('WP5.3 the status bar gets light text on the dark enamel', async () => {
    const { page, context } = await app();
    const [style] = await calls(page, 'StatusBar', 'setStyle');
    assert.equal(style.options.style, 'DARK');
    await context.close();
});

// ── WP5.4 password reset through the app's URL scheme ───────────────────────

test('WP5.4 in the app the reset email is asked to lead back into the app', async () => {
    const { page, context } = await app({}, { supabase: true });
    const recover = [];
    page.on('request', r => { if (/\/auth\/v1\/recover/.test(r.url())) recover.push(r.url()); });
    await page.click('#sign-in-menu-btn');
    await page.click('#forgot-btn');
    await page.fill('#reset-email', 'player@example.test');
    await page.click('#app-dialog-primary');
    await page.waitForFunction(() => document.getElementById('toast').textContent.includes('reset link'));
    assert.equal(recover.length, 1);
    assert.equal(new URL(recover[0]).searchParams.get('redirect_to'), 'de.aziz.quantquiz://auth');
    await context.close();
});

// supabase-js checks that the access token is a well-formed JWT (the signature is the server's
// business): a token with the test user and an expiry in 2100, unsigned
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const TEST_JWT = [b64({ alg: 'HS256', typ: 'JWT' }),
    b64({ sub: '00000000-0000-4000-8000-000000000001', role: 'authenticated', aud: 'authenticated', exp: 4102444800 }), 'test'].join('.');
const RESET_LINK = `de.aziz.quantquiz://auth#access_token=${TEST_JWT}&expires_at=4102444800&expires_in=3600`
                 + '&refresh_token=test-refresh-token&token_type=bearer&type=recovery';

test('WP5.4 the reset link opens the app: signed in, asked for the new password', async () => {
    const { page, context } = await app({}, { supabase: true });
    await fire(page, 'App.appUrlOpen', { url: RESET_LINK });
    await page.waitForSelector('#app-dialog.active');
    assert.equal(await page.textContent('#app-dialog-title'), 'Set a new password');
    await context.close();
});

test('WP5.4 the reset link that starts the app (launch URL) asks for the new password as well', async () => {
    const { page, context } = await app({ launchUrl: RESET_LINK }, { supabase: true });
    await page.waitForSelector('#app-dialog.active');
    assert.equal(await page.textContent('#app-dialog-title'), 'Set a new password');
    await context.close();
});

test('WP5.4 a second reset link in the same app session asks for the new password again', async () => {
    // Review S1: in the app the page stays loaded, so "shown once" must not mean "once per app run"
    const { page, context } = await app({}, { supabase: true });
    await fire(page, 'App.appUrlOpen', { url: RESET_LINK });
    await page.waitForSelector('#app-dialog.active');
    await page.click('#app-dialog-secondary');                          // Later
    await page.waitForSelector('#app-dialog:not(.active)', { state: 'attached' });
    await fire(page, 'App.appUrlOpen', { url: RESET_LINK.replace('test-refresh-token', 'second-refresh-token') });
    await page.waitForSelector('#app-dialog.active');
    assert.equal(await page.textContent('#app-dialog-title'), 'Set a new password');
    await context.close();
});

test('WP5.4 the launch link is handled once: not again on the retained event, not again after a reload', async () => {
    // Review S2: getLaunchUrl keeps returning the link that started the app, and Android and
    // iOS also deliver it as a retained appUrlOpen
    const { page, context } = await app({ launchUrl: RESET_LINK }, { supabase: true });
    const sessions = [];
    page.on('request', r => { if (/\/auth\/v1\/user/.test(r.url())) sessions.push(r.url()); });
    await page.waitForSelector('#app-dialog.active');
    await fire(page, 'App.appUrlOpen', { url: RESET_LINK });            // the same link once more
    await page.clock.runFor(500);
    await page.click('#app-dialog-secondary');                          // Later
    await page.waitForSelector('#app-dialog:not(.active)', { state: 'attached' });
    await page.clock.runFor(500);
    assert.equal(await page.locator('#app-dialog.active').count(), 0, 'no second dialog for the same link');
    const before = sessions.length;
    await page.reload();                                                // e.g. back from the Impressum
    await page.waitForSelector('#start-btn');
    await page.clock.runFor(1000);
    assert.equal(await page.locator('#app-dialog.active').count(), 0, 'not asked again after a reload');
    assert.equal(sessions.length, before, 'the old tokens are not sent again');
    await context.close();
});

test('WP5.4 an expired link that opens the app says so; other links are ignored', async () => {
    const { page, context } = await app({}, { supabase: true });
    await fire(page, 'App.appUrlOpen', { url: 'https://example.com/#access_token=x&refresh_token=y&type=recovery' });
    await page.clock.runFor(500);
    assert.equal(await page.locator('#app-dialog.active').count(), 0, 'not our link');
    const sessions = [];
    page.on('request', r => { if (/\/auth\/v1\/(user|token)/.test(r.url())) sessions.push(r.url()); });
    await fire(page, 'App.appUrlOpen', { url: 'de.aziz.quantquiz://auth#error=access_denied&error_code=otp_expired' });
    await page.waitForFunction(() => document.getElementById('toast').textContent.includes('expired'));
    assert.equal(await page.locator('#app-dialog.active').count(), 0);
    assert.deepEqual(sessions, [], 'no session is set from an error link');
    await context.close();
});

test('WP5.3 Android edge to edge: the insets Capacitor passes as CSS variables keep the page clear of the bars', async () => {
    const { page, context } = await app();
    const pad = () => page.evaluate(() => {
        const s = getComputedStyle(document.body);
        return [s.paddingTop, s.paddingBottom];
    });
    assert.deepEqual(await pad(), ['0px', '0px'], 'no insets on a desktop browser');
    await page.evaluate(() => {
        document.documentElement.style.setProperty('--safe-area-inset-top', '40px');
        document.documentElement.style.setProperty('--safe-area-inset-bottom', '24px');
    });
    assert.deepEqual(await pad(), ['40px', '24px']);
    await context.close();
});
