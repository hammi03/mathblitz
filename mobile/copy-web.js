// Copies the QuantQuiz web app into www/ for Capacitor (npm run copy). The web root has no
// build step; this is a plain copy of what the page loads. Left out: the service worker (the app
// ships its files inside the package), the share preview image, Vercel and repo internals.
const fs   = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const WWW  = path.join(__dirname, 'www');

// Everything index.html, impressum.html and datenschutz.html load
const ENTRIES = ['index.html', 'impressum.html', 'datenschutz.html', 'manifest.webmanifest', 'css', 'js', 'fonts', 'icons'];
// Not needed inside the app
const SKIP = new Set(['icons/og-image.png']);

fs.rmSync(WWW, { recursive: true, force: true });
let files = 0;
for (const entry of ENTRIES) {
    const from = path.join(ROOT, entry);
    if (!fs.existsSync(from)) throw new Error(`missing in the web root: ${entry}`);
    fs.cpSync(from, path.join(WWW, entry), {
        recursive: true,
        filter: src => {
            const rel = path.relative(ROOT, src).split(path.sep).join('/');
            if (SKIP.has(rel)) return false;
            if (fs.statSync(src).isFile()) files++;
            return true;
        },
    });
}
console.log(`copied ${files} files to www/`);
