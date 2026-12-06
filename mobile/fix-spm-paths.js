// `cap sync` on Windows writes the local plugin paths in ios/App/CapApp-SPM/Package.swift with
// backslashes, which Swift reads as (invalid) escape sequences: Xcode on a Mac then cannot
// resolve the plugins. Runs after every sync and turns them into forward slashes.
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'ios', 'App', 'CapApp-SPM', 'Package.swift');
if (fs.existsSync(file)) {
    const before = fs.readFileSync(file, 'utf8');
    const after = before.replace(/path:\s*"([^"]+)"/g, (m, p) => m.replace(p, p.split('\\').join('/')));
    if (after !== before) {
        fs.writeFileSync(file, after);
        console.log('Package.swift: plugin paths with forward slashes');
    }
}
