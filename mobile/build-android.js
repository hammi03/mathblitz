// Builds the Android debug APK with the Gradle wrapper (npm run android:debug, after the copy
// and the sync). Windows needs gradlew.bat, macOS and Linux ./gradlew.
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const dir = path.join(__dirname, 'android');
const win = process.platform === 'win32';
// Full path: cmd.exe may be set not to look in the current folder (NoDefaultCurrentDirectoryInExePath)
const result = spawnSync(path.join(dir, win ? 'gradlew.bat' : 'gradlew'), ['assembleDebug', ...process.argv.slice(2)], {
    cwd: dir, stdio: 'inherit', shell: win,
});
if (result.status !== 0) process.exit(result.status ?? 1);
console.log('APK: ' + path.join(dir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'));
