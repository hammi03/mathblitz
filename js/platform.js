/**
 * platform.js — The one place that knows whether QuantQuiz runs as a website or inside
 * the iOS/Android app (Capacitor). Everything native goes through here:
 * haptics, the share sheet, app in the background, the Android back button, links that
 * open the app, and a backup of the player's local data.
 *
 * The web root has no build step, so the plugin packages' JavaScript is not bundled:
 * the app talks to the native plugins through the bridge Capacitor injects
 * (window.Capacitor.nativePromise / addListener). On the website every call falls back
 * to the browser API or does nothing.
 */
const Platform = (() => {

    const cap    = window.Capacitor;
    const native = typeof NATIVE_APP !== 'undefined' && NATIVE_APP && typeof cap?.nativePromise === 'function';

    // A native call never throws into the game: a missing plugin is just a no-op
    function call(plugin, method, options = {}) {
        if (!native) return Promise.resolve(undefined);
        try {
            return Promise.resolve(cap.nativePromise(plugin, method, options)).catch(() => undefined);
        } catch {
            return Promise.resolve(undefined);
        }
    }

    function listen(plugin, event, fn) {
        if (native && typeof cap.addListener === 'function') cap.addListener(plugin, event, fn);
    }

    // ── Haptics ───────────────────────────────────────────────────────────────
    // Sound.js speaks in vibration patterns (navigator.vibrate). iOS has no
    // navigator.vibrate, so in the app each "on" part of a pattern becomes a tap whose
    // strength follows its length, at the same moment it would have buzzed.

    function impactStyle(ms) {
        return ms <= 20 ? 'LIGHT' : ms <= 60 ? 'MEDIUM' : 'HEAVY';
    }

    // → [{ at, style }]: when each tap starts (ms from now) and how strong it is
    function tapsFor(pattern) {
        const parts = Array.isArray(pattern) ? pattern : [pattern];
        const taps = [];
        let at = 0;
        parts.forEach((ms, i) => {
            if (i % 2 === 0 && ms > 0) taps.push({ at, style: impactStyle(ms) });
            at += ms;
        });
        return taps;
    }

    function vibrate(pattern) {
        if (!native) {
            if ('vibrate' in navigator) navigator.vibrate(pattern);
            return;
        }
        for (const tap of tapsFor(pattern)) {
            if (tap.at === 0) call('Haptics', 'impact', { style: tap.style });
            else setTimeout(() => call('Haptics', 'impact', { style: tap.style }), tap.at);
        }
    }

    // ── Share ─────────────────────────────────────────────────────────────────
    // share({ text, file }) → 'shared' | 'cancelled' | 'unavailable'.
    // 'unavailable' means: no share sheet here, the caller copies the text instead.

    const isCancel = e => e?.name === 'AbortError' || /cancel/i.test(String(e?.message ?? e ?? ''));

    function base64Of(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload  = () => resolve(String(reader.result).split(',')[1] ?? '');
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(file);
        });
    }

    async function shareNative(text, file) {
        let files;
        if (file) {
            try {
                // The share sheet takes files by path: the card goes to the app's cache first
                const written = await cap.nativePromise('Filesystem', 'writeFile', {
                    path: file.name || 'quantquiz.png', data: await base64Of(file), directory: 'CACHE',
                });
                if (written?.uri) files = [written.uri];
            } catch { /* no image then, the text still goes out */ }
        }
        try {
            await cap.nativePromise('Share', 'share', files ? { text, files } : { text });
            return 'shared';
        } catch (e) {
            return isCancel(e) ? 'cancelled' : 'unavailable';
        }
    }

    async function shareWeb(text, file) {
        if (file && navigator.canShare?.({ files: [file] })) {
            try {
                await navigator.share({ files: [file], text });
                return 'shared';
            } catch (e) {
                if (e?.name === 'AbortError') return 'cancelled';
                // an image that cannot go out: try the text alone
            }
        }
        if (navigator.share) {
            try {
                await navigator.share({ text });
                return 'shared';
            } catch (e) {
                if (e?.name === 'AbortError') return 'cancelled';
            }
        }
        return 'unavailable';
    }

    function share({ text, file = null }) {
        return native ? shareNative(text, file) : shareWeb(text, file);
    }

    // ── App lifecycle ─────────────────────────────────────────────────────────
    // onBackground(fn): fn runs once each time the app or tab goes to the background.
    // The website only has visibilitychange; the app also reports its own state, and
    // whichever comes first wins until the app is back in front.

    function onBackground(fn) {
        let away = false;
        const leave = () => { if (!away) { away = true; fn(); } };
        const back  = () => { away = false; };
        document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else back(); });
        listen('App', 'appStateChange', state => { if (state?.isActive === false) leave(); else back(); });
    }

    // onBackButton(fn): the Android back button (app only). fn decides what back means;
    // without a listener Android would leave the app from any screen.
    function onBackButton(fn) {
        listen('App', 'backButton', () => fn());
    }

    // The app goes to the background like the home button: Android's convention for
    // back on the first screen (the round state stays as it is)
    function minimize() {
        return call('App', 'minimizeApp');
    }

    // onAppLink(fn): fn(url) for a link that opened the app (password reset), both when
    // it starts the app and when it arrives while the app is running
    function onAppLink(fn) {
        if (!native) return;
        listen('App', 'appUrlOpen', event => { if (event?.url) fn(event.url); });
        call('App', 'getLaunchUrl').then(launch => { if (launch?.url) fn(launch.url); });
    }

    // ── Local data backup ─────────────────────────────────────────────────────
    // The game keeps history, bests, settings and the daily streak in localStorage. iOS
    // may clear a WebView's storage when the phone runs out of space, so the app also
    // keeps a copy in native storage (Preferences) and puts it back on the next start.
    // The sign-in session is not copied: after such a clean-up the player signs in again.

    const BACKUP_KEY = 'quantquiz_backup';
    const isGameKey  = key => key.startsWith('quantquiz_');

    function snapshot() {
        const data = {};
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && isGameKey(key)) data[key] = localStorage.getItem(key);
        }
        return data;
    }

    function backup() {
        if (!native) return Promise.resolve();
        return call('Preferences', 'set', { key: BACKUP_KEY, value: JSON.stringify(snapshot()) });
    }

    // Puts saved values back that localStorage has lost; never overwrites a value that is
    // there (the WebView's copy is always the newer one)
    async function restore() {
        if (!native) return 0;
        const saved = await call('Preferences', 'get', { key: BACKUP_KEY });
        let data;
        try { data = JSON.parse(saved?.value ?? 'null'); } catch { data = null; }
        if (!data || typeof data !== 'object') return 0;
        let restored = 0;
        for (const [key, value] of Object.entries(data)) {
            if (isGameKey(key) && typeof value === 'string' && localStorage.getItem(key) === null) {
                localStorage.setItem(key, value);
                restored++;
            }
        }
        return restored;
    }

    // Resolves when the page may start: in the app after the backup is back in place.
    // The status bar gets light text on the dark enamel background.
    async function ready() {
        if (!native) return;
        call('StatusBar', 'setStyle', { style: 'DARK' });
        await restore();
        onBackground(backup);
    }

    return {
        native, vibrate, share, onBackground, onBackButton, minimize, onAppLink,
        backup, restore, ready, tapsFor,
    };
})();
