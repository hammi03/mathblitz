// F-06 icons, favicon and OG image in the design palette (WP4.3, Totem since WP4.1.3): AK-06.1–06.3.
// Totem (D-037): the mark is a seven-segment Q, lit --led with an unlit --led-ghost segment, in an
// --inset window; the app icon puts that window on the --bg enamel. Before: --text and --hit on --bg.
// The PNGs are made from icons/qq.svg and icons/qq-mark.svg by tests/make-icons.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { ROOT, startServer } = require('./helpers');

const css  = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
const token = name => css.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`))[1].toUpperCase();
const svg  = f => fs.readFileSync(path.join(ROOT, 'icons', f), 'utf8');
const colours = s => [...new Set([...s.matchAll(/#[0-9A-Fa-f]{6}\b/g)].map(m => m[0].toUpperCase()))].sort();

// AK-06.1: the names and sizes the manifest, index.html and the stores already use
const PNGS = {
    'favicon-32.png': [32, 32], 'apple-touch-icon.png': [180, 180], 'icon-192.png': [192, 192],
    'icon-512.png': [512, 512], 'icon-maskable-512.png': [512, 512], 'og-image.png': [1200, 630],
};

test('AK-06.1 every icon file still exists with its old size', () => {
    for (const [f, [w, h]] of Object.entries(PNGS)) {
        const b = fs.readFileSync(path.join(ROOT, 'icons', f));
        assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [w, h], f);
    }
    for (const f of ['qq.svg', 'qq-mark.svg']) assert.ok(fs.existsSync(path.join(ROOT, 'icons', f)), f);
});

test('F-06 the SVG mark uses the palette: --led and --led-ghost in an --inset window, on --bg as an icon', () => {
    assert.deepEqual(colours(svg('qq-mark.svg')), [token('inset'), token('led'), token('led-ghost')].sort());
    assert.deepEqual(colours(svg('qq.svg')), [token('bg'), token('inset'), token('led'), token('led-ghost')].sort());
});

let server, browser, page;
test.before(async () => {
    server = await startServer(); browser = await chromium.launch();
    page = await browser.newPage();
    await page.goto(server.url + '/icons/qq.svg');
});
test.after(async () => { await browser?.close(); await server?.close(); });

// Pixel statistics of a PNG, decoded in the browser
async function inspect(file) {
    return page.evaluate(async ({ url, bg, led, text, inset }) => {
        const bmp = await createImageBitmap(await (await fetch(url)).blob());
        const c = new OffscreenCanvas(bmp.width, bmp.height), ctx = c.getContext('2d');
        ctx.drawImage(bmp, 0, 0);
        const d = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
        const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
        const near = (i, col) => Math.abs(d[i] - col[0]) + Math.abs(d[i + 1] - col[1]) + Math.abs(d[i + 2] - col[2]) < 40;
        const [B, L, T, I] = [rgb(bg), rgb(led), rgb(text), rgb(inset)];
        let ledPx = 0, textPx = 0, insetPx = 0, outside = 0;
        const cx = bmp.width / 2, cy = bmp.height / 2, r = Math.min(cx, cy) * 0.8;
        for (let y = 0; y < bmp.height; y++) for (let x = 0; x < bmp.width; x++) {
            const i = (y * bmp.width + x) * 4;
            if (near(i, L)) ledPx++;
            if (near(i, T)) textPx++;
            if (near(i, I)) insetPx++;
            const ink = d[i + 3] > 0 && !near(i, B);
            if (ink && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > r) outside++;
        }
        const corner = [...d.slice(0, 3)], alpha0 = d[3];
        return { w: bmp.width, h: bmp.height, ledPx, textPx, insetPx, outside, corner, alpha0 };
    }, { url: `${server.url}/icons/${file}`, bg: token('bg'), led: token('led'), text: token('text'), inset: token('inset') });
}

test('F-06 the PNG icons are drawn in the new palette', async () => {
    for (const f of ['favicon-32.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png']) {
        const s = await inspect(f);
        assert.ok(s.ledPx > 0 && s.insetPx > 0, `${f}: no --led or --inset pixels`);
    }
});

test('AK-06.2 the maskable icon is full-bleed --bg and its motif sits inside the inner 80 % circle', async () => {
    const s = await inspect('icon-maskable-512.png');
    assert.equal(s.alpha0, 255);
    assert.deepEqual(s.corner, [1, 3, 5].map(i => parseInt(token('bg').slice(i, i + 2), 16)));
    assert.equal(s.outside, 0, `${s.outside} motif pixels outside the safe zone`);
});

test('AK-06.3 og-image.png is 1200×630 on --bg with the name in --text', async () => {
    const s = await inspect('og-image.png');
    assert.deepEqual([s.w, s.h], [1200, 630]);
    assert.deepEqual(s.corner, [1, 3, 5].map(i => parseInt(token('bg').slice(i, i + 2), 16)));
    assert.ok(s.textPx > 4000, `too little --text for a readable name (${s.textPx} px)`);
    assert.ok(s.ledPx > 500, `too little --led for the problem window (${s.ledPx} px)`);
});
