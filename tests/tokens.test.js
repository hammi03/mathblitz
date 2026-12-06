// AK-01.1 / AK-01.5: colours, fonts, radii and shadows live only in :root; fonts are self-hosted.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./helpers');

const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');

// Splits the stylesheet into the first :root block and everything else
function splitRoot(src) {
    const start = src.indexOf(':root');
    const open  = src.indexOf('{', start);
    let depth = 0, end = open;
    for (let i = open; i < src.length; i++) {
        if (src[i] === '{') depth++;
        if (src[i] === '}' && --depth === 0) { end = i; break; }
    }
    return { root: src.slice(open + 1, end), rest: src.slice(0, start) + src.slice(end + 1) };
}

test('AK-01.1 no colour values outside :root (comments ignored)', () => {
    const { rest } = splitRoot(css);
    const code = rest.replace(/\/\*[\s\S]*?\*\//g, '');
    const hits = code.split('\n')
        .map((line, i) => ({ line: line.trim(), n: i + 1 }))
        .filter(({ line }) => /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|\bhwb\(|\blab\(|\blch\(/.test(line));
    assert.deepEqual(hits, [], 'colour literals outside :root');
});

test('AK-01.1 the :root block defines the spec tokens', () => {
    const { root } = splitRoot(css);
    for (const t of ['bg', 'surface', 'surface-2', 'inset', 'text', 'muted', 'hit', 'miss', 'spark', 'duel', 'violet'])
        assert.match(root, new RegExp(`--${t}:\\s*#[0-9A-Fa-f]{6}`), `--${t} missing`);
    assert.match(root, /--font-num:/);
    // Totem (WP4.1.3, D-037): enamel sign plates have tight corners; was 24px / 18px for Arcade Night
    assert.match(root, /--r-lg:\s*8px/);
    assert.match(root, /--r-md:\s*6px/);
});

test('AK-01.5 fonts are self-hosted with OFL text, swap, and small enough', () => {
    const faces = [...css.matchAll(/@font-face\s*{([^}]*)}/g)].map(m => m[1]);
    assert.ok(faces.length >= 2);
    let total = 0;
    for (const f of faces) {
        assert.match(f, /font-display:\s*swap/);
        const file = f.match(/url\('\.\.\/(fonts\/[^']+\.woff2)'\)/)?.[1];
        assert.ok(file, 'font must come from fonts/');
        assert.ok(fs.existsSync(path.join(ROOT, file)), `${file} missing`);
        total += fs.statSync(path.join(ROOT, file)).size;
    }
    // One SIL OFL text per font family (several weights of one family share it), and every
    // file small: Totem (D-037) has three families in six files, so the old count per face
    // and the size check on one "display font" became a check per family and per file
    const licences = fs.readdirSync(path.join(ROOT, 'fonts')).filter(n => /^OFL-.+\.txt$/.test(n));
    for (const f of faces) {
        const family = f.match(/font-family:\s*'([^']+)'/)[1].replace(/\s+/g, '');
        const own = licences.filter(n => family.startsWith(n.slice(4, -4))).sort((a, b) => b.length - a.length)[0];
        assert.ok(own, `no OFL text for ${family}`);
        assert.match(fs.readFileSync(path.join(ROOT, 'fonts', own), 'utf8'), /SIL Open Font License/i, own);
        const file = f.match(/fonts\/([^']+)/)[1];
        assert.ok(fs.statSync(path.join(ROOT, 'fonts', file)).size <= 120 * 1024, `${file} over 120 kB`);
    }
    assert.ok(total > 0);
    // Spec review L9: the fonts together stay in the 120 kB budget of ARCADE §7
    assert.ok(total <= 120 * 1024, `fonts total ${total} bytes, over 120 kB`);
});

test('AK-01.5 no Google Fonts link anywhere', () => {
    for (const f of ['index.html', 'impressum.html', 'datenschutz.html', 'css/style.css']) {
        assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), 'utf8'), /fonts\.(googleapis|gstatic)\.com/, f);
    }
});

test('AK-01.6 manifest and theme-color match --bg', () => {
    const { root } = splitRoot(css);
    const bg = root.match(/--bg:\s*(#[0-9A-Fa-f]{6})/)[1].toLowerCase();
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
    assert.equal(manifest.theme_color.toLowerCase(), bg);
    assert.equal(manifest.background_color.toLowerCase(), bg);
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert.equal(html.match(/<meta name="theme-color" content="(#[0-9A-Fa-f]{6})"/)[1].toLowerCase(), bg);
});

// B-16 / B-25 / WP4.4: every token in use exists, none refers to itself, no legacy aliases
// Our own scripts: js/*.js (js/vendor/ holds third-party libraries since WP5.2, no tokens there)
const SOURCES = ['css/style.css', 'index.html',
    ...fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f)];
// Custom properties that are set from outside the stylesheet, not tokens: per element by script
// (confetti), and the safe-area insets Capacitor's Android WebView sets on the page (WP5.3)
const LOCAL_PROPS = new Set(['--dx', '--dy', '--rot',
    '--safe-area-inset-top', '--safe-area-inset-right', '--safe-area-inset-bottom', '--safe-area-inset-left']);

test('WP4.4 every var(--token) used in CSS, HTML and JS is defined in :root', () => {
    const { root } = splitRoot(css);
    const defined = new Set([...root.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]));
    const missing = [];
    for (const f of SOURCES) {
        const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
        for (const [, name] of src.matchAll(/var\((--[\w-]+)/g))
            if (!defined.has(name) && !LOCAL_PROPS.has(name)) missing.push(`${f}: ${name}`);
        // setSaveStatus-style helpers build `var(--${color})` from a word: those words must be tokens too
        for (const [, word] of src.matchAll(/setSaveStatus\([^)]*,\s*'([\w-]+)'\)/g))
            if (!defined.has('--' + word)) missing.push(`${f}: --${word} (setSaveStatus)`);
    }
    assert.deepEqual([...new Set(missing)], []);
});

test('WP4.4 no token is defined through itself (--shadow-pop had no value)', () => {
    const { root } = splitRoot(css);
    const circular = [...root.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)]
        .filter(([, name, value]) => value.includes(`var(${name})`)).map(([, name]) => name);
    assert.deepEqual(circular, []);
});

test('B-25 the legacy alias tokens are gone', () => {
    const { root } = splitRoot(css);
    for (const alias of ['--accent', '--accent2', '--green', '--red', '--yellow', '--surface2', '--border', '--border2'])
        assert.doesNotMatch(root, new RegExp(`${alias}\\s*:`), `${alias} still defined`);
});

// WP4.6: on touch screens :hover sticks to whatever lands under the finger after a tap
test('WP4.6 every :hover rule only applies on devices that can hover', () => {
    const code = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const bare = code.split('\n').map((l, i) => ({ l: l.trim(), n: i + 1 }))
        .filter(({ l }) => l.includes(':hover') && !l.startsWith('@media (hover: hover)'));
    assert.deepEqual(bare, []);
});
