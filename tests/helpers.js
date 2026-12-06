// Shared test helpers: static server on a free port, vm loader for the plain-script modules,
// and a browser page that is a guest with every Supabase request blocked.
const http = require('node:http');
const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
    '.json': 'application/json', '.webmanifest': 'application/manifest+json',
    '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2',
};

// Serves the repo root; port 0 = the OS picks a free one.
function startServer() {
    const server = http.createServer((req, res) => {
        let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
        if (p.endsWith('/')) p += 'index.html';
        const file = path.join(ROOT, p);
        if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
            res.writeHead(404); res.end('not found'); return;
        }
        res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
    });
    return new Promise(resolve => server.listen(0, '127.0.0.1', () => {
        resolve({ url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise(r => server.close(r)) });
    }));
}

// Loads one of the global-module scripts (const X = (() => ...)()) into a vm context and returns X.
// Timers and Date are looked up at call time so node:test mock timers can replace them.
function loadModule(file, name, globals = {}) {
    const sandbox = {
        Math, Number, JSON, console,
        Date: { now: () => Date.now() },
        setTimeout:    (...a) => globalThis.setTimeout(...a),
        clearTimeout:  (...a) => globalThis.clearTimeout(...a),
        setInterval:   (...a) => globalThis.setInterval(...a),
        clearInterval: (...a) => globalThis.clearInterval(...a),
        ...globals,
    };
    const ctx = vm.createContext(sandbox);
    // Like the page: the shared engine (js/questions.js) is loaded before the modules that use it
    const files = file === 'questions.js' ? [file] : ['questions.js', file];
    for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), ctx, { filename: f });
    vm.runInContext(`globalThis.__m = ${name};`, ctx);
    return ctx.__m;
}

const SUPABASE = /^https?:\/\/[^/]*\.supabase\.co\//;

// New page: guest, mobile viewport, Supabase blocked. Records request origins, blocked calls, console errors.
async function openApp(browser, { viewport = { width: 390, height: 844 }, blockSupabaseJs = false, ...ctxOpts } = {}) {
    const context = await browser.newContext({ viewport, hasTouch: true, serviceWorkers: 'block', ...ctxOpts });
    const log = { origins: new Set(), supabase: [], errors: [] };
    await context.route(SUPABASE, route => { log.supabase.push(route.request().url()); route.abort(); });
    // Only for the "supabase-js did not load" test; otherwise the real supabase-js loads and its
    // calls are blocked above. supabase-js comes from our own origin since WP5.2 (was jsDelivr).
    if (blockSupabaseJs) await context.route(/\/js\/vendor\/supabase-js/, route => route.abort());
    const page = await context.newPage();
    page.on('request', r => { try { log.origins.add(new URL(r.url()).origin); } catch { /* data: urls */ } });
    page.on('pageerror', e => log.errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') log.errors.push(m.text()); });
    return { page, context, log };
}

// A signed-in player against a fake Supabase that runs inside the test: every request to
// *.supabase.co is answered here and never leaves the machine (no production access).
// rpc: { name: body => response }, a response of failRpc(...) answers with an error;
// rest: { table: () => rows } for table reads; auth: { token|signup|logout|recover|user: () => response }
// for the auth endpoints (default: an empty success). Every RPC call is recorded in app.log.rpc.
const SUPABASE_REF = /https:\/\/(\w+)\.supabase\.co/.exec(fs.readFileSync(path.join(ROOT, 'js', 'config.js'), 'utf8'))[1];
const TEST_USER = {
    id: '00000000-0000-4000-8000-000000000001', email: 'player@example.test',
    aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {},
};

const failRpc = (status = 500, message = 'test failure') => ({ __status: status, body: { message } });
const hangRpc = () => ({ __hang: true });

// The fake backend alone (a guest with a reachable server); signedIn() adds a session
async function fakeSupabase(app, opts = {}) {
    return signedIn(app, { ...opts, session: false });
}

async function signedIn(app, { rpc = {}, rest = {}, auth = {}, profile = {}, session: withSession = true } = {}) {
    const session = {
        access_token: 'test-access-token', refresh_token: 'test-refresh-token', token_type: 'bearer',
        expires_in: 3600, expires_at: 4102444800,   // 2100: never refreshed during a test
        user: TEST_USER,
    };
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    app.log.rpc = [];
    // Registered after openApp's blocking route, so it takes precedence
    await app.context.route(SUPABASE, async route => {
        const req  = route.request();
        const url  = new URL(req.url());
        const json = (body, status = 200) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
        const reply = out => out?.__hang ? undefined                   // never answered: a dead connection
                           : out?.__status ? json(out.body, out.__status) : json(out);
        const authCall = /^\/auth\/v1\/(\w+)$/.exec(url.pathname)?.[1];
        if (authCall && auth[authCall]) return reply(auth[authCall]());
        if (url.pathname === '/auth/v1/user') return json(TEST_USER);
        if (url.pathname.startsWith('/auth/v1/')) return json({});
        const call = /^\/rest\/v1\/rpc\/(\w+)$/.exec(url.pathname);
        if (call) {
            const body = req.postDataJSON();
            app.log.rpc.push({ name: call[1], body });
            if (!rpc[call[1]]) return json({ message: `rpc ${call[1]} not mocked` }, 404);
            return reply(rpc[call[1]](body));
        }
        const single = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
        if (url.pathname === '/rest/v1/profiles') {
            const row = { id: TEST_USER.id, username: 'tester', total_xp: 0, current_streak: 0, longest_streak: 0, ...profile };
            return json(single ? row : [row]);
        }
        const table = url.pathname.replace('/rest/v1/', '');
        if (rest[table]) return reply(rest[table]());
        return json(single ? null : []);
    });
    if (withSession) {
        await app.page.addInitScript(([key, value]) => localStorage.setItem(key, value),
            [`sb-${SUPABASE_REF}-auth-token`, JSON.stringify(session)]);
    }
    return app;
}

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

module.exports = { ROOT, startServer, loadModule, openApp, signedIn, fakeSupabase, failRpc, hangRpc, answer, TEST_USER };
