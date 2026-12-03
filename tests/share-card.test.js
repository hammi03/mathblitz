// F-03 share card on the design tokens (WP4.2, Totem since WP4.1.3): AK-03.1–03.3
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { ROOT, startServer, openApp } = require('./helpers');

let server, browser;
test.before(async () => { server = await startServer(); browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); await server?.close(); });

const SRC = fs.readFileSync(path.join(ROOT, 'js', 'share-card.js'), 'utf8');

test('AK-03.1 share-card.js has no hex colour and no rgb() literal', () => {
    const code = SRC.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    assert.doesNotMatch(code, /#[0-9a-fA-F]{3,8}\b/);
    assert.doesNotMatch(code, /\brgba?\(/);
});

// Same shapes buildCardData() produces in js/main.js, with the longest values the app can show
const HOST = 'www.getquantquiz.com';
const SAMPLES = {
    daily:     { title: 'Daily challenge', date: 'Dec 3', headline: '20/20', headlineLabel: 'correct',
                 stats: [['Time', '123s'], ['Accuracy', '100%'], ['Day streak', '365']],
                 grid: Array.from({ length: 20 }, (_, i) => i % 4 !== 3), host: HOST },
    practice:  { title: 'Practice daily', date: 'Dec 3', headline: '7/20', headlineLabel: 'correct',
                 stats: [['Time', '59s'], ['Accuracy', '35%']], grid: Array.from({ length: 20 }, (_, i) => i < 7), host: HOST },
    sprint:    { title: 'Sprint, medium', date: '10 questions', headline: '123.4s', headlineLabel: '10 of 10 correct',
                 stats: [['Accuracy', '100%'], ['Best streak', '10'], ['Day streak', '365']],
                 grid: Array(10).fill(true), host: HOST },
    classic:   { title: 'Classic, hard', date: '90 seconds', headline: '12345', headlineLabel: 'points',
                 stats: [['Correct', '999'], ['Accuracy', '100%'], ['Day streak', '365']], grid: null, host: HOST },
    zen:       { title: 'Zen', date: null, headline: '1234', headlineLabel: 'correct answers',
                 stats: [['Accuracy', '100%'], ['Best streak', '999']], grid: null, host: HOST },
    community: { title: 'Community problems', date: null, headline: '20', headlineLabel: 'correct answers',
                 stats: [['Accuracy', '95%'], ['Best streak', '19']], grid: null, host: HOST },
    fourStats: { title: 'Classic, medium', date: '60 seconds', headline: '99999', headlineLabel: 'points',
                 stats: [['Correct', '9999'], ['Accuracy', '100%'], ['Best streak', '9999'], ['Day streak', '9999']],
                 grid: null, host: HOST },
};

test('AK-03.2/03.3 every mode renders a 1080×1350 PNG; no text runs past the edge; colours come from the tokens', async () => {
    const { page, context, log } = await openApp(browser);
    await page.goto(server.url + '/');
    await page.waitForSelector('#start-btn');
    // Record every text draw with its real extent
    await page.evaluate(() => {
        window.__draws = [];
        const P = CanvasRenderingContext2D.prototype, fill = P.fillText;
        P.fillText = function (text, x, y, ...rest) {
            const m = this.measureText(text);
            window.__draws.push({ text: String(text), left: x - m.actualBoundingBoxLeft, right: x + m.actualBoundingBoxRight,
                                  top: y - m.actualBoundingBoxAscent, bottom: y + m.actualBoundingBoxDescent, font: this.font });
            return fill.call(this, text, x, y, ...rest);
        };
    });

    for (const [mode, data] of Object.entries(SAMPLES)) {
        const out = await page.evaluate(async d => {
            window.__draws = [];
            const blob = await ShareCard.render(d);
            const bmp  = await createImageBitmap(blob);
            const c    = new OffscreenCanvas(bmp.width, bmp.height);
            const ctx  = c.getContext('2d');
            ctx.drawImage(bmp, 0, 0);
            const px   = [...ctx.getImageData(4, 4, 1, 1).data].slice(0, 3);
            return { type: blob.type, w: bmp.width, h: bmp.height, px, draws: window.__draws,
                     bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() };
        }, data);
        assert.equal(out.type, 'image/png', mode);
        assert.equal(out.w, 1080, mode);
        assert.equal(out.h, 1350, mode);
        const hex = '#' + out.px.map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
        assert.equal(hex, out.bg.toUpperCase(), `${mode}: background is not --bg`);
        assert.ok(out.draws.length >= 6, `${mode}: too little text drawn`);
        for (const d of out.draws) {
            assert.ok(d.left >= 40 && d.right <= 1080 - 40 && d.top >= 0 && d.bottom <= 1350,
                `${mode}: "${d.text}" (${d.font}) runs outside the card: ${Math.round(d.left)}..${Math.round(d.right)}`);
        }
        // DSEG7 Classic ships one weight (700): the card must not ask for another one
        // (was: Lilita One, one weight 400, before Totem D-037)
        for (const d of out.draws.filter(x => /DSEG7/.test(x.font)))
            assert.match(d.font, /^(700|bold)\b/, `${mode}: synthetic weight "${d.font}"`);   // canvas reports 700 as "bold"
    }
    assert.deepEqual(log.errors.filter(e => !/Failed to load resource|ERR_FAILED/.test(e)), []);
    await context.close();
});

// Totem (D-037): every number sits on its own unlit segments, drawn first in --led-ghost
// (each digit an 8) at the same place. That layer is meant to lie under the lit digits, so
// it is left out of the overlap check; every other text still must not touch another.
test('AK-03.3 stat columns never overlap, even with four long values', async () => {
    const { page, context } = await openApp(browser);
    await page.goto(server.url + '/');
    await page.waitForSelector('#start-btn');
    const draws = await page.evaluate(async d => {
        const out = [];
        const P = CanvasRenderingContext2D.prototype, fill = P.fillText;
        const probe = document.createElement('canvas').getContext('2d');
        probe.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--led-ghost').trim();
        const ghost = probe.fillStyle;   // normalised the way the canvas reports it
        P.fillText = function (text, x, y, ...rest) {
            const m = this.measureText(text);
            if (this.fillStyle !== ghost)
                out.push({ text: String(text), left: x - m.actualBoundingBoxLeft, right: x + m.actualBoundingBoxRight,
                           top: y - m.actualBoundingBoxAscent, bottom: y + m.actualBoundingBoxDescent });
            return fill.call(this, text, x, y, ...rest);
        };
        await ShareCard.render(d);
        P.fillText = fill;
        return out;
    }, SAMPLES.fourStats);
    const overlaps = [];
    for (let i = 0; i < draws.length; i++) for (let j = i + 1; j < draws.length; j++) {
        const a = draws[i], b = draws[j];
        if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)
            overlaps.push(`"${a.text}" × "${b.text}"`);
    }
    assert.deepEqual(overlaps, []);
    await context.close();
});
