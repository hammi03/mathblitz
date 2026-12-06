// Lint setup for the whole repo. It lives in tests/ so the repo root stays a plain
// static site (no root package.json, see CLAUDE.md). npm run lint runs it from the root.
const js      = require('@eslint/js');
const globals = require('globals');

// The app is classic <script> tags sharing one global scope (order in index.html).
// Each module below defines one global that later scripts read.
const appGlobals = {
    // js/config.js
    SUPABASE_URL: 'readonly', SUPABASE_KEY: 'readonly', DUEL_SERVER_URL: 'readonly',
    DUELS_ONLINE: 'readonly', PUSH_REMINDERS: 'readonly', COMMUNITY_MODE: 'readonly',
    NATIVE_APP: 'readonly', APP_AUTH_LINK: 'readonly',
    // modules
    Platform: 'readonly', Analytics: 'readonly', track: 'readonly', DB: 'readonly', Sound: 'readonly',
    Questions: 'readonly', Game: 'readonly', Daily: 'readonly', Usernames: 'readonly', BotDuel: 'readonly',
    DuelClient: 'readonly', UI: 'readonly', escapeHtml: 'readonly',
    ShareCard: 'readonly', RANKS: 'readonly', getRankForXP: 'readonly', App: 'readonly',
    // Libraries: supabase-js (js/vendor), socket.io (loaded for online duels only)
    supabase: 'readonly', io: 'readonly',
};

module.exports = [
    {
        ignores: ['**/node_modules/**', 'graphify-out/**', 'mobile/android/**', 'mobile/ios/**',
                  'mobile/www/**', 'js/vendor/**', 'tests/screenshots/**'],
    },
    js.configs.recommended,
    {
        files: ['js/**/*.js'],
        languageOptions: {
            ecmaVersion: 2022,
            sourceType: 'script',
            globals: { ...globals.browser, ...appGlobals },
        },
        rules: {
            // A top-level const is how a script exports its module to the next script
            'no-unused-vars': ['error', { vars: 'local', args: 'none', caughtErrors: 'none' }],
            'no-redeclare': ['error', { builtinGlobals: false }],
            eqeqeq: ['error', 'smart'],
            'no-implicit-globals': 'off',
        },
    },
    {
        files: ['sw.js'],
        languageOptions: { sourceType: 'script', globals: globals.serviceworker },
    },
    {
        files: ['server/**/*.js', 'tests/**/*.js', 'mobile/*.js'],
        languageOptions: { ecmaVersion: 2022, sourceType: 'commonjs', globals: { ...globals.node } },
        rules: { 'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }] },
    },
    {
        // Test code runs page functions in the browser via page.evaluate
        files: ['tests/**/*.js'],
        languageOptions: { globals: { ...globals.browser, ...appGlobals } },
    },
];
