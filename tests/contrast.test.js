// AK-01.2: every text/background pair from the spec reaches WCAG AA, computed from the tokens.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./helpers');

const css  = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
const root = css.slice(css.indexOf('{', css.indexOf(':root')), css.indexOf('}', css.indexOf(':root')));
const tok  = name => root.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`))?.[1];

function luminance(hex) {
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a, b) {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}

// [text token, background token, minimum]; 4.5 for normal text, 3 for large (>= 24 px or 19 px bold)
const PAIRS = [
    ['text',  'bg', 4.5], ['text', 'surface', 4.5], ['text', 'surface-2', 4.5], ['text', 'inset', 4.5],
    ['muted', 'bg', 4.5], ['muted', 'surface', 4.5], ['muted', 'surface-2', 4.5], ['muted', 'inset', 4.5],
    ['hit',    'bg', 4.5], ['hit',    'surface', 4.5], ['hit',    'surface-2', 4.5],
    ['miss',   'bg', 4.5], ['miss',   'surface', 4.5], ['miss',   'surface-2', 4.5],
    ['spark',  'bg', 4.5], ['spark',  'surface', 4.5], ['spark',  'surface-2', 4.5],
    ['duel',   'bg', 4.5], ['duel',   'surface', 4.5], ['duel',   'surface-2', 4.5],
    ['violet', 'bg', 4.5], ['violet', 'surface', 4.5], ['violet', 'surface-2', 4.5],
    // dark text on the bright fills (buttons, badges)
    ['bg', 'hit', 4.5], ['bg', 'spark', 4.5], ['bg', 'duel', 4.5], ['bg', 'miss', 4.5], ['bg', 'violet', 4.5],
    // Totem (WP4.1.3): ink lettering on the white plates and their input wells
    ['ink', 'plate', 4.5], ['ink-muted', 'plate', 4.5], ['hit-ink', 'plate', 4.5], ['miss-ink', 'plate', 4.5],
    ['warn-ink', 'plate', 4.5], ['ink', 'plate-well', 4.5], ['ink-muted', 'plate-well', 4.5],
    // lit segments and labels inside the black windows
    ['led', 'inset', 4.5], ['led-dim', 'inset', 4.5], ['led-red', 'inset', 4.5],   // led-go removed in WP4.1.4: green is for the pump keys only
    ['duel', 'inset', 4.5],
    // lettering on the keys and on a lit (amber) plate
    ['ink', 'steel', 4.5], ['ink', 'pump', 4.5], ['ink', 'spark', 4.5], ['plate', 'go', 4.5], ['plate', 'alarm', 4.5],
    ['ink', 'rank-bronze', 4.5], ['ink', 'rank-silver', 4.5], ['ink', 'rank-silver2', 4.5], ['ink', 'rank-gold', 4.5],
];

for (const [fg, bg, min] of PAIRS) {
    test(`--${fg} on --${bg} >= ${min}:1`, () => {
        const a = tok(fg), b = tok(bg);
        assert.ok(a && b, `token missing: ${!a ? fg : bg}`);
        const r = ratio(a, b);
        assert.ok(r >= min, `${a} on ${b} is ${r.toFixed(2)}:1`);
    });
}
