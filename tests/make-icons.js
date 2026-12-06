// Makes the PNG icons and the OG image from icons/qq.svg and icons/qq-mark.svg in the
// design tokens of css/style.css (F-06). Run from tests/: node make-icons.js
// Same file names and sizes as before (AK-06.1); tests/icons.test.js checks the result.
// node make-icons.js mobile: only the app sources in mobile/assets/ (WP5.7), from which
// @capacitor/assets makes every iOS and Android size (cd mobile && npm run assets).
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { ROOT, startServer } = require('./helpers');

const css   = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
const token = name => css.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`))[1];
const BG = token('bg'), TEXT = token('text'), MUTED = token('muted'), INSET = token('inset');

// Page with the fonts and the mark; `body` is the image at its exact size
const page = (base, w, h, body) => `<!DOCTYPE html><html><head><meta charset="utf-8"><base href="${base}/">
<link rel="stylesheet" href="css/style.css">
<style>html,body{margin:0;padding:0;width:${w}px;height:${h}px;min-height:0;overflow:hidden;background:transparent}</style>
</head><body>${body}</body></html>`;

const centred = (size, markW, bg, radius = 0) =>
    `<div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;background:${bg};border-radius:${radius}px">
       <img src="icons/qq-mark.svg" style="width:${markW}px;height:auto;display:block">
     </div>`;

const JOBS = [
    // The square icons use the SVG itself (rounded corners, transparent outside)
    { file: 'favicon-32.png',  w: 32,  h: 32,  body: `<img src="icons/qq.svg" style="width:32px;height:32px;display:block">` },
    { file: 'icon-192.png',    w: 192, h: 192, body: `<img src="icons/qq.svg" style="width:192px;height:192px;display:block">` },
    { file: 'icon-512.png',    w: 512, h: 512, body: `<img src="icons/qq.svg" style="width:512px;height:512px;display:block">` },
    // iOS masks the corners itself: full square, no transparency
    { file: 'apple-touch-icon.png', w: 180, h: 180, body: centred(180, 128, BG) },
    // Maskable: full bleed, the mark well inside the inner 80 % circle (AK-06.2)
    { file: 'icon-maskable-512.png', w: 512, h: 512, body: centred(512, 270, BG) },
    // Link preview 1200×630 (AK-06.3)
    // Link preview 1200×630 (AK-06.3): the sign's name in enamel lettering, a problem in its window
    { file: 'og-image.png', w: 1200, h: 630, body: `
      <div style="width:1200px;height:630px;background:${BG};display:flex;align-items:center;gap:60px;padding:0 84px;box-sizing:border-box">
        <img src="icons/qq-mark.svg" style="width:230px;height:230px;flex:none">
        <div>
          <div style="font-family:var(--font-plate);font-style:italic;font-weight:800;font-size:168px;line-height:0.9;color:${TEXT}">QuantQuiz</div>
          <div style="font-family:var(--font-plate);font-weight:600;font-size:46px;margin-top:18px;white-space:nowrap;color:${MUTED}">Mental math in 60-second rounds</div>
          <div style="display:inline-flex;align-items:center;gap:18px;margin-top:30px;padding:16px 26px;background:${INSET};border-radius:8px">
            <span class="led" data-ghost="88" style="font-size:64px">47</span>
            <span style="font-family:var(--font-plate);font-weight:800;font-size:52px;line-height:1;color:${INSET};background:${TEXT};border-radius:5px;padding:0 10px">×</span>
            <span class="led" data-ghost="88" style="font-size:64px">28</span>
          </div>
        </div>
      </div>` },
];

// Sources for @capacitor/assets: iOS takes icon-only (no transparency, iOS rounds the corners);
// Android's adaptive icon is the mark in the inner safe zone on the enamel background
const MOBILE_JOBS = [
    { dir: 'mobile/assets', file: 'icon-only.png',       w: 1024, h: 1024, body: centred(1024, 728, BG) },
    { dir: 'mobile/assets', file: 'icon-foreground.png', w: 1024, h: 1024, body: centred(1024, 680, 'transparent') },
    { dir: 'mobile/assets', file: 'icon-background.png', w: 1024, h: 1024, body: `<div style="width:1024px;height:1024px;background:${BG}"></div>` },
    { dir: 'mobile/assets', file: 'splash.png',          w: 2732, h: 2732, body: centred(2732, 520, BG) },
    { dir: 'mobile/assets', file: 'splash-dark.png',     w: 2732, h: 2732, body: centred(2732, 520, BG) },
];

(async () => {
    const onlyMobile = process.argv[2] === 'mobile';
    const jobs = onlyMobile ? MOBILE_JOBS : JOBS;
    const server  = await startServer();
    const browser = await chromium.launch();
    try {
        for (const job of jobs) {
            const p = await browser.newPage({ viewport: { width: job.w, height: job.h }, deviceScaleFactor: 1 });
            // Served from the app's own origin: fonts from another origin would need CORS
            const html = page(server.url, job.w, job.h, job.body);
            await p.route(server.url + '/__icon.html', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
            await p.goto(server.url + '/__icon.html', { waitUntil: 'networkidle' });
            // Load both faces explicitly: fonts.ready alone can resolve before a face is requested
            const loaded = await p.evaluate(async () => {
                await Promise.all([document.fonts.load('italic 800 150px "Barlow Condensed"'), document.fonts.load('600 44px "Barlow Condensed"'),
                    document.fonts.load('700 64px "DSEG7 Classic"', '0123456789')]);
                await document.fonts.ready;
                return document.fonts.check('italic 800 150px "Barlow Condensed"') && document.fonts.check('700 64px "DSEG7 Classic"', '0');
            });
            if (!loaded) throw new Error('Barlow Condensed or DSEG7 did not load');
            fs.mkdirSync(path.join(ROOT, job.dir || 'icons'), { recursive: true });
            const out = path.join(ROOT, job.dir || 'icons', job.file);
            await p.screenshot({ path: out, omitBackground: true, clip: { x: 0, y: 0, width: job.w, height: job.h } });
            console.log('wrote', job.file);
            await p.close();
        }
    } finally {
        await browser.close();
        await server.close();
    }
})();
