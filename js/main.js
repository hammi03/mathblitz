/**
 * main.js — App controller.
 * Wires menu, auth, countdown, game loop, results, leaderboard, daily, streaks.
 */

// ── Rank system (global so ui.js leaderboard rendering can access) ─────────
const RANKS = [
    { name: 'Bronze',    icon: '🥉', min: 0,    cls: 'rank-bronze'  },
    { name: 'Silver I',  icon: '🥈', min: 1000, cls: 'rank-silver'  },
    { name: 'Silver II', icon: '🥈', min: 2500, cls: 'rank-silver2' },
    { name: 'Gold',      icon: '🥇', min: 5000, cls: 'rank-gold'    },
];
function getRankForXP(xp) {
    let r = RANKS[0];
    for (const rk of RANKS) if (xp >= rk.min) r = rk;
    return r;
}

const App = (() => {

    let settings = {
        mode:       'classic',
        difficulty: 'easy',
        operations: ['mul'],
        timeLimit:  60,
    };

    let currentUser     = null;
    let currentUsername = null;
    let classicTimer    = null;
    let zenTimer        = null;
    let zenElapsed      = 0;
    let countdownActive = false;
    let currentXP       = 0;      // server-side total_xp of the signed-in user
    let dailyDone       = false;  // signed-in user has started today's daily
    let session         = null;   // { sessionId, questions } of the running server-scored game
    let currentStreak   = 0;      // day streak of the signed-in user
    let lastResult      = null;   // { state, elapsed } of the last finished game, for sharing

    const lb = { mode: 'classic', difficulty: 'medium', timeLimit: 60 };

    // ── XP & Rank helpers ─────────────────────────────────────────────────────

    // A number in a seven-segment window, its unit lettered beside it
    function led(value, unit) {
        return `<span class="led">${escapeHtml(String(value))}</span> <span class="unit">${unit}</span>`;
    }

    function canSubmit(xp)   { return xp >= RANKS[2].min; }  // Silver II+ (enforced server-side too)

    function updateRankBadge(xp) {
        const badge = document.getElementById('rank-badge');
        if (!currentUser) { badge.className = 'rank-badge hidden'; return; }
        const rank = getRankForXP(xp);
        badge.innerHTML = `<span class="rank-name">${escapeHtml(rank.name)}</span>`;
        badge.className   = `rank-badge ${rank.cls}`;
    }

    // ── Device storage ────────────────────────────────────────────────────────
    // localStorage can be full, switched off (private mode, some WebViews) or hold broken
    // data. None of that may stop a round from ending (B-26): reads fall back, failed
    // writes are skipped.

    function readStored(key, fallback) {
        try {
            const v = JSON.parse(localStorage.getItem(key));
            return v ?? fallback;
        } catch {
            return fallback;
        }
    }

    function writeStored(key, value) {
        try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full or unavailable */ }
    }

    // ── History helpers ───────────────────────────────────────────────────────

    const HISTORY_KEY = 'quantquiz_history';

    function loadHistory() {
        const hist = readStored(HISTORY_KEY, []);
        return Array.isArray(hist) ? hist : [];
    }

    function saveGameHistory(state, elapsed) {
        const hist = loadHistory();
        hist.unshift({
            ts:        Date.now(),
            mode:      state.mode,
            diff:      state.difficulty,
            score:     state.score,
            correct:   state.correct,
            wrong:     state.wrong,
            streak:    state.bestStreak,
            elapsed:   parseFloat(elapsed),
            questions: state.answeredQuestions ?? [],
        });
        if (hist.length > 20) hist.length = 20;
        writeStored(HISTORY_KEY, hist);
    }

    // ── Daily goal + play streak (local, works for guests too) ────────────────
    // Counted in UTC days, like the daily, the guest daily streak and the account
    // streak, so all of them change day at the same moment (WP3.4).

    const DAILY_GOAL   = 3;   // rounds per day
    const PROGRESS_KEY = 'quantquiz_progress';


    // { last: 'YYYY-MM-DD', streak, rounds } — rounds counts today's finished games
    function loadProgress() {
        try {
            const p = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}');
            const today = Daily.getTodayISO();
            const alive = p.last === today || p.last === Daily.isoDaysBefore(today, 1);
            return {
                last:   p.last ?? null,
                streak: alive ? (p.streak ?? 0) : 0,
                rounds: p.last === today ? (p.rounds ?? 0) : 0,
            };
        } catch {
            return { last: null, streak: 0, rounds: 0 };
        }
    }

    function recordRound() {
        const p     = loadProgress();
        const today = Daily.getTodayISO();
        const firstToday = p.last !== today;
        const next = {
            last:   today,
            streak: firstToday ? p.streak + 1 : p.streak,
            rounds: p.rounds + 1,
        };
        try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(next)); } catch { /* private mode */ }
        return { ...next, goalJustMet: next.rounds === DAILY_GOAL };
    }

    // Set when the last finished round had no answers: it didn't count
    let emptyRound = false;

    // Pips + one line of text; shared by the menu and the results screen
    function renderToday(el) {
        const p       = loadProgress();
        const done    = Math.min(p.rounds, DAILY_GOAL);
        const atRisk  = p.rounds === 0 && p.streak > 0;
        const pips    = Array.from({ length: DAILY_GOAL }, (_, i) =>
            `<span class="pip${i < done ? ' on' : ''}"></span>`).join('');
        const restart = emptyRound && el.closest('#screen-results');
        const text =
            restart                   ? "No answers, so it didn't count. Play again!" :
            atRisk                    ? 'Play today to keep your streak alive' :
            p.rounds === 0            ? `Today's goal: ${DAILY_GOAL} rounds` :
            p.rounds < DAILY_GOAL     ? `${DAILY_GOAL - p.rounds} more ${DAILY_GOAL - p.rounds === 1 ? 'round' : 'rounds'} to today's goal` :
                                        `Goal done for today`;
        const streak = p.streak > 0
            ? `<span class="today-streak"><span class="led">${p.streak}</span> ${p.streak === 1 ? 'day' : 'days'}</span>` : '';
        el.classList.toggle('at-risk', atRisk && !restart);
        el.classList.toggle('empty-round', !!restart);
        el.classList.toggle('goal-done', p.rounds >= DAILY_GOAL);
        el.innerHTML = `<span class="pips">${pips}</span><span class="today-text">${text}</span>${streak}`;
    }

    function refreshToday() {
        document.querySelectorAll('.today-strip').forEach(renderToday);
    }

    // ── Local storage ─────────────────────────────────────────────────────────

    function storageKey(mode, diff, time) {
        return mode === 'classic'
            ? `quantquiz_best_${mode}_${diff}_${time}s`
            : `quantquiz_best_${mode}_${diff}`;
    }
    function getBest(mode, diff, time) {
        const v = readStored(storageKey(mode, diff, time), null);
        return typeof v === 'number' && Number.isFinite(v) ? v : null;
    }
    function setBest(mode, diff, time, value) {
        const cur    = getBest(mode, diff, time);
        const better = cur === null || (mode === 'sprint' ? value < cur : value > cur);
        if (better) writeStored(storageKey(mode, diff, time), value);
        return better;
    }
    function formatBest(mode, diff, time) {
        if (mode === 'daily') return dailyDone ? 'Done today ✓' : '—';
        const v = getBest(mode, diff, time);
        if (v === null) return '—';
        return mode === 'sprint' ? v + 's' : String(v);
    }

    // ── Auth ──────────────────────────────────────────────────────────────────

    function initAuth() {
        DB.onAuthChange((event, user) => {
            if (event === 'TOKEN_REFRESHED') return;
            loadUser(user);
            // Back from the reset email: signed in with a recovery session
            if (user && (event === 'PASSWORD_RECOVERY' || DB.authLink.recovery)) openNewPassword();
        });

        // An expired or already used email link lands here with #error=…
        if (DB.authLink.error) {
            UI.toast('This link has expired or was already used. Please request a new one.');
            clearAuthHash();
        }

        // App: the reset email opens the app through its URL scheme (WP5.4)
        Platform.onAppLink(async url => {
            if (!url.startsWith(APP_AUTH_LINK)) return;
            let link;
            try { link = await DB.openAuthLink(url); } catch { link = { recovery: false, error: 'offline' }; }
            // No answer is not an expired link (review C2): the link may still work later
            if (link.error === 'offline') UI.toast(NO_CONNECTION);
            else if (link.error) UI.toast('This link has expired or was already used. Please request a new one.');
            else if (link.recovery) {
                // The app's page stays loaded: every new reset link asks again (review S1)
                recoveryShown = false;
                openNewPassword();
            }
        });

        document.querySelectorAll('.modal-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                document.querySelectorAll('.modal-tab').forEach(t => t.classList.remove('active'));
                document.querySelectorAll('.modal-pane').forEach(p => p.classList.remove('active'));
                tab.classList.add('active');
                document.getElementById(`tab-${tab.dataset.tab}`).classList.add('active');
            });
        });

        document.getElementById('signin-btn').addEventListener('click', async () => {
            const email = document.getElementById('signin-email').value.trim();
            const pass  = document.getElementById('signin-password').value;
            const errEl = document.getElementById('signin-error');
            errEl.textContent = '';
            try {
                setLoading('signin-btn', true);
                await DB.signIn(email, pass);
                closeAuthModal();
            } catch (e) {
                errEl.textContent = friendlySigninError(e);
            } finally {
                setLoading('signin-btn', false);
            }
        });

        document.getElementById('signup-btn').addEventListener('click', async () => {
            const username = document.getElementById('signup-username').value.trim();
            const email    = document.getElementById('signup-email').value.trim();
            const pass     = document.getElementById('signup-password').value;
            const errEl    = document.getElementById('signup-error');
            errEl.textContent = '';
            errEl.style.color = '';
            const nameCheck = Usernames.check(username);
            if (nameCheck === 'format') {
                errEl.textContent = 'Username: 3–20 characters, only letters, numbers and _.';
                return;
            }
            if (nameCheck === 'blocked') {
                errEl.textContent = "That username isn't allowed. Please choose another.";
                return;
            }
            if (pass.length < PASSWORD_MIN) {
                errEl.textContent = `Please choose a longer password (at least ${PASSWORD_MIN} characters).`;
                return;
            }
            try {
                setLoading('signup-btn', true);
                if (!(await DB.isUsernameAvailable(username))) {
                    errEl.textContent = 'That username is already taken.';
                    return;
                }
                const data = await DB.signUp(email, pass, username);
                // With email confirmation on, Supabase answers an existing address with
                // a user that has no identities instead of an error
                if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
                    showEmailTaken(errEl, email);
                    return;
                }
                track('signup');
                if (data.session) {
                    closeAuthModal();
                } else {
                    errEl.style.color = 'var(--hit-ink)';
                    errEl.textContent = 'Account created! Check your email to confirm, then sign in.';
                }
            } catch (e) {
                if (SIGNUP_TAKEN.test(`${e?.code ?? ''} ${e?.message ?? ''}`)) showEmailTaken(errEl, email);
                else errEl.textContent = friendlySignupError(e);
            } finally {
                setLoading('signup-btn', false);
            }
        });

        document.getElementById('auth-close').addEventListener('click', () => {
            track('guest_continue');
            closeAuthModal();
        });
        document.getElementById('sign-in-menu-btn').addEventListener('click', openAuthModal);
        document.getElementById('forgot-btn').addEventListener('click', () => openForgotPassword());
        const signOutBtn = document.getElementById('sign-out-btn');
        signOutBtn.addEventListener('click', async () => {
            signOutBtn.disabled    = true;
            signOutBtn.textContent = 'Signing out…';
            try {
                await DB.signOut();   // signs out on this device even without an answer (B-34)
            } finally {
                signOutBtn.disabled    = false;
                signOutBtn.textContent = 'Sign out';
            }
        });
    }

    async function loadUser(user) {
        currentUser = user;
        if (user) {
            const profile = await DB.getProfile(user.id);
            currentUsername = profile?.username ?? user.email.split('@')[0];
            currentXP       = profile?.total_xp ?? 0;
            updateStreakDisplay(profile?.current_streak ?? 0);
            dailyDone = await DB.hasUserCompletedDaily(user.id, Daily.getTodayISO());
        } else {
            currentUsername = null;
            currentXP       = 0;
            loadGuestDaily();
        }
        updateUserBar();
        updateDailyButton();
    }

    // ── Auth errors in plain words (never the raw Supabase message) ───────────

    // The same minimum for signing up and for a new password after a reset
    const PASSWORD_MIN = 8;
    const NETWORK_ERROR = /fetch|network|failed to|load failed|timeout/i;
    const NO_CONNECTION = "Couldn't reach the server. Check your connection and try again.";

    const SIGNIN_ERRORS = [
        [/invalid_credentials|invalid login/i,   'Wrong email or password.'],
        [/email_not_confirmed|not confirmed/i,   'Please confirm your email address first. The link is in the email we sent you.'],
        [/rate|too many|429/i,                   'Too many attempts. Please wait a minute and try again.'],
        [NETWORK_ERROR,                          NO_CONNECTION],
    ];

    function friendlySigninError(e) {
        const text = `${e?.code ?? ''} ${e?.message ?? ''} ${e?.status ?? ''}`;
        return SIGNIN_ERRORS.find(([re]) => re.test(text))?.[1] ?? "Sign-in didn't work. Please try again.";
    }

    const SIGNUP_TAKEN = /user_already_exists|email_exists|already registered|already exists/i;
    const SIGNUP_ERRORS = [
        [/email_address_invalid|invalid.*email|valid email/i, 'Please enter a valid email address.'],
        [/weak_password|password.*(short|least|characters)/i, `Please choose a longer password (at least ${PASSWORD_MIN} characters).`],
        [/rate|too many|429/i,                                'Too many attempts. Please wait a minute and try again.'],
        [NETWORK_ERROR,                                       NO_CONNECTION],
        [/username/i,                                         'That username is already taken.'],
    ];

    function friendlySignupError(e) {
        const text = `${e?.code ?? ''} ${e?.message ?? ''} ${e?.status ?? ''}`;
        return SIGNUP_ERRORS.find(([re]) => re.test(text))?.[1] ?? "Sign-up didn't work. Please try again.";
    }

    // "This email already has an account. Sign in or reset your password."
    function showEmailTaken(errEl, email) {
        errEl.style.color = 'var(--ink)';
        errEl.innerHTML = 'This email already has an account. ' +
            '<button type="button" class="link-btn" data-go="signin">Sign in</button> or ' +
            '<button type="button" class="link-btn" data-go="forgot">reset your password</button>.';
        errEl.querySelector('[data-go="signin"]').addEventListener('click', () => {
            document.getElementById('signin-email').value = email;
            showAuthTab('signin');
            document.getElementById('signin-password').focus();
        });
        errEl.querySelector('[data-go="forgot"]').addEventListener('click', () => openForgotPassword(email));
    }

    // ── Password reset ────────────────────────────────────────────────────────

    const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    function showAuthTab(name) {
        document.querySelectorAll('.modal-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
        document.querySelectorAll('.modal-pane').forEach(p => p.classList.toggle('active', p.id === `tab-${name}`));
    }

    // Asks for the email and sends the reset link. The answer is always the
    // same neutral toast, so nobody can find out whether an address has an account.
    async function openForgotPassword(prefill = '') {
        const email = prefill || document.getElementById('signin-email').value.trim();
        closeAuthModal();
        let chosen = '';
        const choice = await UI.dialog({
            title: 'Reset your password',
            body: `<p>Enter the email of your account. We'll send you a link to set a new password.</p>
                   <div class="form-group">
                       <label for="reset-email">Email</label>
                       <input type="email" id="reset-email" autocomplete="email" inputmode="email" placeholder="you@example.com" value="${escapeHtml(email)}" aria-describedby="reset-error">
                   </div>
                   <p class="auth-error" id="reset-error" aria-live="polite"></p>`,
            primary:   'Send reset link',
            secondary: 'Back to sign in',
            onOpen:    overlay => overlay.querySelector('#reset-email').focus(),
            onPrimary: () => {
                const field = document.getElementById('reset-email');
                chosen = field.value.trim();
                if (!EMAIL_RE.test(chosen)) {
                    document.getElementById('reset-error').textContent = 'Please enter a valid email address.';
                    field.setAttribute('aria-invalid', 'true');
                    field.focus();
                    return false;
                }
            },
        });
        if (choice === 'secondary') { openAuthModal(); showAuthTab('signin'); return; }
        if (choice !== 'primary') return;
        try {
            await DB.requestPasswordReset(chosen);
            UI.toast("If an account exists for this email, we've sent a reset link.");
        } catch (e) {
            // Only problems on our side or with sending show up here – never "no such account"
            UI.toast(/rate|limit|too many|429/i.test(e?.message || '') || e?.status === 429
                ? 'Too many requests. Please wait a minute and try again.'
                : "Couldn't send the email right now. Please try again later.");
        }
    }

    // Removes what is left of an auth link (#access_token…, #error=…) from the address bar
    function clearAuthHash() {
        if (/access_token|error|type=/.test(location.hash)) history.replaceState(history.state, '', location.pathname + location.search);
    }

    const UPDATE_ERRORS = [
        [/different from the old|same_password/i, "Please choose a password you haven't used before."],
        [/weak|pwned|leaked/i,                    'That password is too easy to guess. Try a longer one.'],
        [/session|expired|jwt|not.*logged/i,      'This reset link has expired. Please request a new one.'],
        [NETWORK_ERROR,                           NO_CONNECTION],
    ];

    // Shown once after the reset link: two fields, at least 8 characters, equal
    let recoveryShown = false;

    function openNewPassword() {
        if (recoveryShown) return;
        recoveryShown = true;
        clearAuthHash();
        closeAuthModal();
        const err = msg => {
            document.getElementById('newpw-error').textContent = msg;
        };
        UI.dialog({
            title: 'Set a new password',
            body: `<p>Choose a new password for your account.</p>
                   <div class="form-group">
                       <label for="newpw-1">New password</label>
                       <input type="password" id="newpw-1" autocomplete="new-password" minlength="8" aria-describedby="newpw-hint newpw-error">
                       <span class="field-hint" id="newpw-hint">At least 8 characters.</span>
                   </div>
                   <div class="form-group">
                       <label for="newpw-2">Repeat new password</label>
                       <input type="password" id="newpw-2" autocomplete="new-password" minlength="8" aria-describedby="newpw-error">
                   </div>
                   <p class="auth-error" id="newpw-error" aria-live="polite"></p>`,
            primary:   'Save password',
            secondary: 'Later',
            onOpen:    overlay => overlay.querySelector('#newpw-1').focus(),
            onPrimary: () => {
                const f1 = document.getElementById('newpw-1');
                const f2 = document.getElementById('newpw-2');
                const save = document.getElementById('app-dialog-primary');
                [f1, f2].forEach(f => f.removeAttribute('aria-invalid'));
                if (f1.value.length < PASSWORD_MIN) {
                    err(`The password needs at least ${PASSWORD_MIN} characters.`);
                    f1.setAttribute('aria-invalid', 'true'); f1.focus();
                    return false;
                }
                if (f1.value !== f2.value) {
                    err("The passwords don't match.");
                    f2.setAttribute('aria-invalid', 'true'); f2.focus();
                    return false;
                }
                err('');
                save.disabled = true;
                save.textContent = 'Saving…';
                DB.updatePassword(f1.value)
                    .then(() => {
                        UI.closeDialog('primary');
                        UI.toast("Your password has been updated. You're signed in.");
                    })
                    .catch(e => {
                        const text = `${e?.code ?? ''} ${e?.message ?? ''}`;
                        err(UPDATE_ERRORS.find(([re]) => re.test(text))?.[1] ?? "Couldn't save the password. Please try again.");
                        save.disabled = false;
                        save.textContent = 'Save password';
                    });
                return false;   // stays open until the update is through
            },
        });
    }

    function openAuthModal() {
        if (!DB.isConfigured) { UI.toast('Sign-in is unavailable right now. Please try again later.'); return; }
        document.getElementById('auth-modal').classList.add('active');
    }
    function closeAuthModal() {
        document.getElementById('auth-modal').classList.remove('active');
    }

    function updateUserBar() {
        document.getElementById('user-guest').classList.toggle('hidden', !!currentUser);
        document.getElementById('user-loggedin').classList.toggle('hidden', !currentUser);
        if (currentUser) document.getElementById('user-display-name').textContent = currentUsername;
        updateRankBadge(currentXP);
        refreshBest();
    }

    function updateStreakDisplay(streak) {
        currentStreak = streak;
        document.getElementById('streak-count').textContent = streak;
        document.getElementById('streak-noun').textContent  = streak === 1 ? 'daily' : 'dailies';
        // The window always shows the streak; it lights up once there is one
        const led = document.getElementById('daily-streak-led');
        led.textContent = String(streak > 0 ? streak : 0);
        led.classList.toggle('dim', !(streak > 0));
    }

    // Guests: daily state and streak live in this browser
    function loadGuestDaily() {
        dailyDone = Daily.guestDone();
        updateStreakDisplay(Daily.guestStreak());
    }

    function setLoading(btnId, loading) {
        const btn = document.getElementById(btnId);
        btn.disabled = loading;
        btn.textContent = loading ? '...' : (btnId === 'signin-btn' ? 'Sign in' : 'Create account');
    }

    // ── Menu ──────────────────────────────────────────────────────────────────

    function initMenu() {
        if (!COMMUNITY_MODE) document.getElementById('community-mode-btn').remove();
        loadPrefs();

        document.querySelectorAll('.mode-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                if (btn.id === 'community-mode-btn' && !DB.isConfigured) {
                    UI.toast('Community problems are unavailable right now. Please try again later.');
                    return;
                }
                settings.mode = btn.dataset.mode;
                savePrefs();
                refreshMenu();
            });
        });

        document.querySelectorAll('[data-diff]').forEach(btn => {
            btn.addEventListener('click', () => {
                settings.difficulty = btn.dataset.diff;
                savePrefs();
                refreshMenu();
            });
        });

        document.querySelectorAll('[data-time]').forEach(btn => {
            btn.addEventListener('click', () => {
                settings.timeLimit = parseInt(btn.dataset.time, 10);
                savePrefs();
                refreshMenu();
            });
        });

        document.getElementById('start-btn').addEventListener('click', startGame);
        document.getElementById('play-teaser').textContent = teaserQuestion();
        initSoundToggles();
        document.getElementById('daily-mode-btn').addEventListener('click', startDaily);

        // Back on the menu after a daily: Play uses the remembered settings again
        document.addEventListener('screenchange', e => {
            if (e.detail !== 'menu') return;
            loadPrefs();
            refreshMenu();
        });
        document.getElementById('leaderboard-btn').addEventListener('click', showLeaderboard);
        document.getElementById('history-btn').addEventListener('click', showHistory);
        const notifBtn = document.getElementById('notif-btn');
        notifBtn.classList.toggle('hidden', !PUSH_REMINDERS);
        if (PUSH_REMINDERS) notifBtn.addEventListener('click', requestNotificationPermission);

        // Daily mode setup
        document.getElementById('daily-date-label').textContent = Daily.getDateLabel();
        updateDailyButton();
        // Keep the "next daily" countdown and the today strip current while the menu is open
        setInterval(() => {
            if (!document.getElementById('screen-menu').classList.contains('active')) return;
            document.getElementById('daily-date-label').textContent = Daily.getDateLabel();
            updateDailyButton();
            refreshToday();
        }, 60000);
    }

    // A taste of the game on the Play card, new on every load: "47 × 8 = ?"
    function teaserQuestion() {
        const pick = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
        let a;
        do { a = pick(12, 49); } while (a % 10 === 0);
        return `${a} × ${pick(3, 9)} = ?`;
    }

    function updateDailyButton() {
        const done    = dailyDone;
        const badge   = document.getElementById('daily-done-badge');
        const desc    = document.getElementById('daily-mode-desc');
        const btn     = document.getElementById('daily-mode-btn');
        badge.classList.toggle('hidden', !done);
        btn.classList.toggle('done', done);
        desc.innerHTML    = withMarks(done ? `Done ✓ Next one in ${timeToNextDaily()}`
                                           : '20 questions, the same for everyone');
    }

    // The daily resets at 00:00 UTC
    function timeToNextDaily() {
        const now  = new Date();
        const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
        const mins = Math.max(1, Math.ceil((next - now) / 60000));
        const h = Math.floor(mins / 60), m = mins % 60;
        return h > 0 ? `${h} h ${m} min` : `${m} min`;
    }

    // The daily starts straight from its card and doesn't change the remembered mode
    function startDaily() {
        if (dailyDone || countdownActive) return;
        settings.mode = 'daily';
        startGame();
    }

    // ── Sound switch (menu and game screen) ───────────────────────────────────

    // Speaker icon; the state is in aria-pressed, the name stays "Sound"
    const SPEAKER = '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/>';
    const ICON_ON  = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">${SPEAKER}` +
                     '<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    const ICON_OFF = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">${SPEAKER}` +
                     '<path d="M16 9.5l5 5m0-5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

    function initSoundToggles() {
        const buttons = document.querySelectorAll('.sound-toggle');
        const render  = () => buttons.forEach(b => {
            b.innerHTML = Sound.isEnabled() ? ICON_ON : ICON_OFF;
            b.setAttribute('aria-pressed', String(Sound.isEnabled()));
            b.title = Sound.isEnabled() ? 'Sound on' : 'Sound off';
        });
        buttons.forEach(b => b.addEventListener('click', () => { Sound.toggle(); render(); }));
        render();
    }

    // ── Remembered settings ───────────────────────────────────────────────────

    const PREFS_KEY  = 'quantquiz_prefs';
    const MENU_MODES = COMMUNITY_MODE ? ['classic', 'sprint', 'zen', 'community'] : ['classic', 'sprint', 'zen'];

    function loadPrefs() {
        try {
            const p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
            settings.mode       = MENU_MODES.includes(p.mode) ? p.mode : 'classic';
            if (['easy', 'medium', 'hard'].includes(p.difficulty)) settings.difficulty = p.difficulty;
            if ([30, 60, 90].includes(p.timeLimit))                settings.timeLimit  = p.timeLimit;
        } catch {
            settings.mode = 'classic';
        }
    }

    function savePrefs() {
        try {
            localStorage.setItem(PREFS_KEY, JSON.stringify({
                mode: settings.mode, difficulty: settings.difficulty, timeLimit: settings.timeLimit,
            }));
        } catch { /* private mode: settings just aren't remembered */ }
    }

    function describeSettings() {
        const diff = settings.difficulty;
        switch (settings.mode) {
            case 'sprint':    return `Sprint, 10 questions, ${diff}`;
            case 'zen':       return `Zen, no clock, ${diff}`;
            case 'community': return 'Community problems';
            default:          return `Classic, ${settings.timeLimit} seconds, ${diff}`;
        }
    }

    function refreshMenu() {
        document.querySelectorAll('.mode-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.mode === settings.mode);
            b.setAttribute('aria-pressed', String(b.dataset.mode === settings.mode));
        });
        document.getElementById('classic-led').textContent = String(settings.timeLimit);
        document.querySelectorAll('[data-diff]').forEach(b => b.classList.toggle('active', b.dataset.diff === settings.difficulty));
        document.querySelectorAll('[data-time]').forEach(b => b.classList.toggle('active', parseInt(b.dataset.time, 10) === settings.timeLimit));
        document.getElementById('play-config').textContent = describeSettings();
        updateTimeSectionVisibility();
        refreshBest();
        refreshToday();
    }

    function updateTimeSectionVisibility() {
        const isClassic   = settings.mode === 'classic';
        const hideSettings = settings.mode === 'daily' || settings.mode === 'community';
        document.getElementById('settings-row').classList.toggle('hidden', hideSettings);
        document.getElementById('time-section').classList.toggle('hidden', !isClassic);
    }

    function refreshBest() {
        UI.updateBestDisplay(formatBest(settings.mode, settings.difficulty, settings.timeLimit));
    }

    // ── Push notifications ────────────────────────────────────────────────────

    function initServiceWorker() {
        // The app ships its files inside the package: nothing to cache or update (WP5.2)
        if (NATIVE_APP) return;
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('/sw.js').catch(() => {
                // Fails silently on file:// — will work when hosted on HTTPS
            });
        }
    }

    async function requestNotificationPermission() {
        if (!('Notification' in window)) {
            UI.toast('Your browser does not support notifications.');
            return;
        }
        const permission = await Notification.requestPermission();
        const btn = document.getElementById('notif-btn');
        if (permission === 'granted') {
            btn.textContent = '🔔✓';
            btn.style.color = 'var(--hit)';
            new Notification('QuantQuiz', { body: 'Notifications are on.', icon: '/icons/icon-192.png' });
        } else {
            btn.textContent = '🔕';
        }
    }

    // ── Countdown ─────────────────────────────────────────────────────────────

    function runCountdown() {
        return new Promise(resolve => {
            const overlay = document.getElementById('countdown-overlay');
            const numEl   = document.getElementById('countdown-number');

            function show(n) {
                numEl.textContent = n === 0 ? 'GO!' : String(n);
                numEl.style.animation = 'none';
                numEl.offsetHeight;
                numEl.style.animation = '';
                Sound.countdown(n);
            }

            overlay.classList.add('active');
            let n = 3;
            show(n);

            const iv = setInterval(() => {
                n--;
                if (n === 0) {
                    show(0);
                    setTimeout(() => {
                        overlay.classList.remove('active');
                        clearInterval(iv);
                        countdownActive = false;
                        resolve();
                    }, 650);
                } else if (n > 0) {
                    show(n);
                }
            }, 900);
        });
    }

    // ── Game start ────────────────────────────────────────────────────────────

    async function startGame() {
        if (countdownActive) return;
        if (settings.mode === 'daily' && dailyDone) return;
        armPlay();

        countdownActive = true;
        stopTimers();
        session = null;
        document.getElementById('countdown-rules').textContent = rulesLine(settings.mode);
        document.getElementById('finish-btn').classList.toggle('hidden', settings.mode !== 'zen');
        UI.showScreen('game');
        await runCountdown();

        // Questions are fetched after the countdown so the server clock starts with the game.
        // Until they are here the card says so (no problem from the last round on screen).
        const gameSettings = { ...settings };
        UI.showLoading();
        try {
            if (settings.mode === 'daily' && !currentUser) {
                // Guests play the same set as everyone (E6). Without the server they play
                // the local practice set, labelled "Practice daily" so nobody compares the two.
                // The attempt is used up on start either way.
                Daily.markGuestStarted();
                dailyDone = true;
                updateDailyButton();
                const shared = DB.isConfigured ? await DB.getDailyQuestions().catch(() => null) : null;
                gameSettings.predefinedQuestions = shared?.questions ?? Daily.guestQuestions();
                gameSettings.practiceSet = !shared;
            } else if (settings.mode === 'daily') {
                session   = await DB.startDaily();
                dailyDone = true;
                updateDailyButton();
                gameSettings.predefinedQuestions = session.questions;
            } else if (settings.mode === 'community') {
                const qs = await DB.getCommunityQuestions(20).catch(() => null);
                if (!qs) {
                    UI.toast("Couldn't load the community problems. Check your connection and try again.");
                    UI.showScreen('menu');
                    return;
                }
                if (!qs.length) {
                    UI.toast('No community problems yet. Check back soon!');
                    UI.showScreen('menu');
                    return;
                }
                gameSettings.predefinedQuestions = qs;
            } else if ((settings.mode === 'classic' || settings.mode === 'sprint') && currentUser) {
                session = await DB.startGame(settings.mode, settings.difficulty, settings.timeLimit);
                gameSettings.predefinedQuestions = session.questions;
            }
        } catch (e) {
            if (settings.mode === 'daily') {
                if (String(e.message).includes('daily_already_played')) {
                    dailyDone = true;
                    updateDailyButton();
                    UI.toast("You've already played today's daily challenge.");
                } else {
                    UI.toast('Could not start the daily challenge. Check your connection and try again.');
                }
                UI.showScreen('menu');
                return;
            }
            session = null;   // play locally; finishGame reports that the score wasn't saved
        }

        Sound.gameStart();
        UI.showCombo(0);
        UI.clearFeedback();
        track('game_start', {
            mode:       settings.mode,
            difficulty: settings.mode === 'daily' ? 'mixed' : settings.difficulty,
            time:       settings.mode === 'classic' ? settings.timeLimit : 0,
        });
        gameSettings.ranked = session !== null;   // server-scored: the clock cannot be paused
        const state = Game.start(gameSettings);
        UI.updateHUD(state);
        UI.showQuestion(Game.getCurrentQuestion());

        if (settings.mode === 'classic') {
            UI.updateTimer(state.timeLeft);
            startClassicTimer(state.totalTime);
        } else if (settings.mode === 'sprint' || settings.mode === 'daily' || settings.mode === 'community') {
            const total = state.totalQuestions;
            UI.updateSprintProgress(0, total);
        } else {
            zenElapsed = 0;
            UI.updateZenTimer(0);
            zenTimer = setInterval(() => {
                const secs = Math.floor(parseFloat(Game.elapsedSeconds()));   // stands still while paused
                if (secs !== zenElapsed) { zenElapsed = secs; UI.updateZenTimer(secs); }
            }, 250);
        }

        document.getElementById('answer-input').focus();
        if (document.hidden) pauseForBackground();   // the app was left during the 3-2-1
    }

    // One line of rules on the 3-2-1 screen before every round (WP2.6). Signed-in
    // classic, sprint and daily rounds are ranked: their clock cannot be stopped.
    function rulesLine(mode) {
        const rules = {
            classic:   `Answer as many as you can in ${settings.timeLimit} s. Every 3 in a row scores more.`,
            sprint:    '10 questions, fastest time wins. Only 10/10 makes the leaderboard.',
            zen:       'No clock, no pressure. Tap Finish when you are done.',
            daily:     '20 mixed questions, one attempt today. Every 3 in a row scores more.',
            community: '20 problems made by players. Practice only.',
        }[mode] ?? '';
        const ranked = currentUser && DB.isConfigured && ['classic', 'sprint', 'daily'].includes(mode);
        return ranked ? `${rules} Ranked: the clock never stops.` : rules;
    }

    // Polls the game clock; the display and the tick sound change once per second.
    // While the round is paused Game.tick() returns null, so nothing moves.
    function startClassicTimer(totalTime) {
        let shown = totalTime;
        classicTimer = setInterval(() => {
            const result = Game.tick();
            if (!result) return;
            if (result.timeLeft !== shown) {
                shown = result.timeLeft;
                UI.updateTimer(result.timeLeft);
                if (result.timeLeft > 0 && result.timeLeft <= 5) Sound.tick(result.timeLeft);
            }
            if (result.gameOver) { stopTimers(); finishGame(result.state); }
        }, 100);
    }

    // ── Answer submission ─────────────────────────────────────────────────────

    function initAnswerInput() {
        const input  = document.getElementById('answer-input');
        const submit = document.getElementById('submit-btn');

        function handleSubmit() {
            const value = Questions.parseAnswer(input.value);
            if (value === null) return;
            input.value = '';

            const asked  = Game.getCurrentQuestion();
            const result = Game.submitAnswer(value);
            if (!result) return;

            if (result.correct) {
                if (result.state.streak > 0 && result.state.streak % 3 === 0) {
                    Sound.streakMilestone(Math.floor(result.state.streak / 3));
                } else {
                    Sound.correct(result.state.streak);
                }
            } else {
                Sound.wrong();
            }

            UI.showFeedback(result.correct, result.pointsEarned, result.multiplier, result.correctAnswer, result.state.streak, asked?.display);
            UI.updateHUD(result.state);
            if (result.leveledUp) UI.flashLevelUp(result.state.level);

            const isCountable = settings.mode === 'sprint' || settings.mode === 'daily' || settings.mode === 'community';
            if (isCountable) {
                UI.updateSprintProgress(result.state.questionIdx, result.state.totalQuestions);
            }

            if (result.gameOver) {
                stopTimers();
                setTimeout(() => finishGame(result.state), 400);
            } else {
                setTimeout(() => { UI.showQuestion(Game.getCurrentQuestion()); input.focus(); }, 160);
            }
        }

        input.addEventListener('keydown',  e => { if (e.key === 'Enter') handleSubmit(); });
        // The last verdict stays readable until the next answer is being typed
        // (not the "Loading problems…" notice while a round waits for its problems)
        input.addEventListener('input', () => {
            if (input.value && document.getElementById('question-card').getAttribute('aria-busy') !== 'true') UI.clearFeedback();
            // The pop sits at the left of the answer window: the next answer's digits take its place
            if (input.value) document.querySelectorAll('.score-pop').forEach(pop => pop.remove());
        });
        const duelInput = document.getElementById('duel-input');
        duelInput.addEventListener('input', () => {
            if (!duelInput.value) return;
            const fb = document.getElementById('duel-feedback');
            fb.textContent = ' ';
            fb.className   = 'feedback';
        });
        [input, document.getElementById('duel-input')].forEach(el => el.addEventListener('input', () => {
            el.classList.remove('typed');
            void el.offsetWidth;
            el.classList.add('typed');
        }));
        submit.addEventListener('click', handleSubmit);
    }

    // ── Game end ──────────────────────────────────────────────────────────────

    const REJECT_MESSAGES = {
        implausible_speed:  'Score not saved: answers came in faster than humanly possible.',
        session_expired:    'Score not saved: the game took too long to submit.',
        finished_too_early: 'Score not saved: the game ended too early.',
        incomplete:         'Score not saved: not all questions were answered.',
        too_many_answers:   'Score not saved: more answers than one round allows.',
    };

    // Status text whose ✓ is drawn as a mark (the glyph stays in the text)
    function withMarks(text) {
        return escapeHtml(text).replaceAll('✓', UI.mark(true));
    }

    function setSaveStatus(text, color = 'muted') {
        const el = document.getElementById('save-status');
        el.innerHTML = withMarks(text);
        el.style.color = `var(--${color})`;
    }

    async function finishGame(state) {
        if (UI.isDialogOpen()) UI.closeDialog('dismiss');   // the leave dialog of a ranked round
        const elapsed   = Game.elapsedSeconds();
        const submitBtn = document.getElementById('submit-problem-btn');

        // Save to local history (all modes)
        saveGameHistory(state, elapsed);

        // A round only counts (goal, streak, best) once at least one answer was given
        const answered = state.correct + state.wrong;
        const counts   = answered >= 1;
        emptyRound = !counts;

        let isNewBest = false;
        let prevBest  = null;
        if (state.mode === 'classic' || state.mode === 'sprint' || state.mode === 'zen') {
            const bestValue = state.mode === 'sprint' ? parseFloat(elapsed) : state.score;
            prevBest  = getBest(state.mode, state.difficulty, settings.timeLimit);
            if (counts) isNewBest = setBest(state.mode, state.difficulty, settings.timeLimit, bestValue);
            refreshBest();
        }
        const progress = counts ? recordRound() : null;
        if (counts && state.mode === 'daily' && !currentUser) updateStreakDisplay(Daily.recordGuestDaily());
        lastResult = { state, elapsed };

        // A real new best (not the very first round) gets the fanfare and confetti
        const celebrate = isNewBest && prevBest !== null && state.score > 0;
        if (celebrate) Sound.newBest(); else Sound.gameEnd();
        UI.showResults(state, elapsed, { isNewBest, prevBest, celebrate });
        if (progress?.goalJustMet) setTimeout(() => Sound.goal(), celebrate ? 1100 : 600);
        refreshToday();
        Platform.backup();   // app: history, bests and streak also in native storage
        updateResultButtons(state.mode, isNewBest ? null : prevBest);
        prepareShareCard();

        track('game_end', {
            mode:     state.mode,
            score:    state.score,
            accuracy: answered ? Math.round((state.correct / answered) * 100) : 0,
        });
        if (state.mode === 'daily') track('daily_played');
        submitBtn.classList.toggle('hidden', !(COMMUNITY_MODE && currentUser && canSubmit(currentXP)));
        setSaveStatus('');

        if (!session) {
            // Zen and community are practice modes: no leaderboard, no XP
            if (state.mode === 'zen' || state.mode === 'community') return;
            if (currentUser)          setSaveStatus('Offline: score not saved.', 'miss');
            else if (state.mode === 'daily') setSaveStatus('Sign in to save your streak and rank.');
            else if (DB.isConfigured) setSaveStatus('Sign in to compete on the leaderboard');
            return;
        }

        const { sessionId } = session;
        session = null;
        setSaveStatus(state.mode === 'daily' ? 'Saving daily score...' : 'Saving score...');

        try {
            const res = await DB.submitGame(sessionId, state.answers);
            if (!res.ok) {
                setSaveStatus(REJECT_MESSAGES[res.reason] ?? 'Score not saved.', 'miss');
                return;
            }

            const oldRank = getRankForXP(res.old_xp);
            const newRank = getRankForXP(res.total_xp);
            currentXP = res.total_xp;
            updateRankBadge(currentXP);
            if (newRank.name !== oldRank.name) setTimeout(() => UI.showRankUp(oldRank, newRank), 600);
            updateStreakDisplay(res.current_streak);
            submitBtn.classList.toggle('hidden', !(COMMUNITY_MODE && canSubmit(currentXP)));

            if (state.mode === 'sprint') {
                // Show the server-measured time, which is what the leaderboard uses
                document.getElementById('res-hero').textContent = res.elapsed + 's';
                document.getElementById('res-time').textContent = res.elapsed + 's';
                lastResult.elapsed = String(res.elapsed);
            }

            prepareShareCard();

            if (state.mode === 'daily')                           setSaveStatus('Daily score saved! ✓', 'hit');
            else if (state.mode === 'sprint' && res.correct < 10) setSaveStatus('Saved ✓ · Sprint leaderboard needs 10/10 correct', 'hit');
            else                                                  setSaveStatus('Score saved to leaderboard ✓', 'hit');
        } catch (e) {
            // Without an answer the server may still have saved it: say so instead of "not saved"
            setSaveStatus(e?.message === 'timeout' ? 'No answer from the server: the score may not have been saved.'
                                                   : 'Could not save score.', 'miss');
        }
    }

    // ── Leaderboard ───────────────────────────────────────────────────────────

    function showLeaderboard() {
        if (!DB.isConfigured) {
            UI.toast('The leaderboard is unavailable right now. Please try again later.');
            return;
        }
        const validLbModes = ['global', 'classic', 'sprint', 'daily'];
        lb.mode = validLbModes.includes(settings.mode) ? settings.mode : 'classic';
        lb.difficulty = settings.difficulty;
        lb.timeLimit  = settings.timeLimit;
        syncLbFilterUI();
        UI.showScreen('leaderboard');
        loadLeaderboard();
    }

    function syncLbFilterUI() {
        document.querySelectorAll('[data-lb-mode]').forEach(b =>
            b.classList.toggle('active', b.dataset.lbMode === lb.mode));
        document.querySelectorAll('[data-lb-diff]').forEach(b =>
            b.classList.toggle('active', b.dataset.lbDiff === lb.difficulty));
        document.querySelectorAll('[data-lb-time]').forEach(b =>
            b.classList.toggle('active', parseInt(b.dataset.lbTime) === lb.timeLimit));
        const showTime = lb.mode === 'classic';
        const showDiff = lb.mode !== 'daily' && lb.mode !== 'global';
        document.getElementById('lb-time-section').classList.toggle('hidden', !showTime);
        document.querySelectorAll('[data-lb-diff]').forEach(b =>
            b.closest('.section')?.classList.toggle('hidden', !showDiff));
    }

    function initLeaderboard() {
        document.getElementById('lb-back').addEventListener('click', () => UI.showScreen('menu'));

        document.querySelectorAll('[data-lb-mode]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-lb-mode]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                lb.mode = btn.dataset.lbMode;
                syncLbFilterUI();
                loadLeaderboard();
            });
        });

        document.querySelectorAll('[data-lb-diff]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-lb-diff]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                lb.difficulty = btn.dataset.lbDiff;
                loadLeaderboard();
            });
        });

        document.querySelectorAll('[data-lb-time]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-lb-time]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                lb.timeLimit = parseInt(btn.dataset.lbTime, 10);
                loadLeaderboard();
            });
        });
    }

    async function loadLeaderboard() {
        const list = document.getElementById('lb-list');
        list.innerHTML = '<p class="lb-empty">Loading...</p>';

        try {
            let rows;
            if (lb.mode === 'global') {
                rows = await DB.getGlobalLeaderboard();
            } else if (lb.mode === 'daily') {
                rows = await DB.getDailyLeaderboard(Daily.getTodayISO());
            } else {
                rows = await DB.getLeaderboard(lb.mode, lb.difficulty, lb.timeLimit);
            }

            if (rows.length === 0) {
                list.innerHTML = '<p class="lb-empty">No scores yet. Be the first!</p>';
                return;
            }

            list.innerHTML = rows.map((row, i) => {
                const username  = row.username ?? 'anonymous';
                const pos       = i + 1;
                const isMe      = currentUsername && username === currentUsername;
                const place     = `<span class="sr-only">Place </span><span class="led">${pos}</span>`;

                let primary, secondary, rankBadge = '';
                if (lb.mode === 'global') {
                    const r  = getRankForXP(row.total_xp ?? 0);
                    rankBadge = `<span class="rank-badge ${r.cls}">${r.name}</span>`;
                    primary   = led(row.total_xp ?? 0, 'XP');
                    secondary = `streak ${row.current_streak ?? 0} days`;
                } else if (lb.mode === 'sprint') {
                    primary   = led(row.elapsed_seconds.toFixed(2), 's');
                    secondary = `${row.correct}/10 correct`;
                } else if (lb.mode === 'daily') {
                    primary   = led(row.score, 'pts');
                    secondary = `${row.correct}/${row.correct + row.wrong} correct · ${row.elapsed_seconds.toFixed(1)}s`;
                } else {
                    primary   = led(row.score, 'pts');
                    secondary = `streak ×${row.best_streak}`;
                }

                return `
                    <div class="lb-row ${isMe ? 'lb-row-me' : ''}">
                        <span class="lb-rank">${place}</span>
                        <span class="lb-name">
                            <button type="button" class="lb-name-link" data-username="${escapeHtml(username)}">${escapeHtml(username)}${isMe ? ' (you)' : ''}</button>${rankBadge}
                        </span>
                        <div class="lb-scores">
                            <span class="lb-primary">${primary}</span>
                            <span class="lb-secondary">${secondary}</span>
                        </div>
                    </div>`;
            }).join('');

            list.querySelectorAll('.lb-name-link').forEach(el => {
                el.addEventListener('click', () => showProfile(el.dataset.username));
            });
        } catch (e) {
            list.innerHTML = `<p class="lb-empty" style="color:var(--miss)">Could not load the leaderboard. Check your connection and try again.</p>`;
        }
    }

    // ── Duel ─────────────────────────────────────────────────────────────────

    // The share key's label: the ↗ stays in the text, drawn as a mark
    const SHARE_LABEL = '<span class="mark mark-share">↗</span> Share';

    // "3 ✓" under a duel score, with the drawn check
    function setCorrectCount(id, n) {
        document.getElementById(id).innerHTML = `${Number(n)} ${UI.mark(true)}`;
    }

    let _duelPlayerIdx = 0;
    let _duelDuration  = 60;
    let _duelVsBot     = false;
    let _duelAwaiting  = false;   // answer sent, waiting for the server's verdict
    let _duelMyCorrect = 0;       // my right answers in this duel (the verdicts carry no count)
    let _duelLastTick  = 0;
    let _duelWatchdog  = null;

    function showDuelPhase(phase) {
        document.getElementById('duel-searching').classList.toggle('hidden', phase !== 'searching');
        document.getElementById('duel-active').classList.toggle('hidden',    phase !== 'active');
        document.getElementById('duel-result').classList.toggle('hidden',    phase !== 'result');
        if (phase !== 'active') stopDuelWatchdog();
        if (phase === 'result' && duelScreenActive()) UI.focusHeading(document.getElementById('screen-duel'));
    }

    function duelScreenActive() {
        return document.getElementById('screen-duel').classList.contains('active');
    }

    function currentDuelPhase() {
        return ['searching', 'active', 'result'].find(p =>
            !document.getElementById(`duel-${p}`).classList.contains('hidden'));
    }

    function showDuelProblem(icon, title) {
        showDuelPhase('result');
        document.getElementById('duel-result-icon').textContent  = icon;
        document.getElementById('duel-result-title').textContent = title;
        document.getElementById('duel-result-title').dataset.outcome = 'problem';
    }

    // No timer tick for a while = the connection died without a disconnect event
    function startDuelWatchdog() {
        stopDuelWatchdog();
        _duelLastTick = Date.now();
        _duelWatchdog = setInterval(() => {
            if (_duelPaused) { _duelLastTick = Date.now(); return; }   // no ticks while paused
            if (Date.now() - _duelLastTick < 6000) return;
            DuelClient.disconnect();
            showDuelProblem('⚠️', 'Connection lost');
        }, 1000);
    }

    function stopDuelWatchdog() {
        if (_duelWatchdog) { clearInterval(_duelWatchdog); _duelWatchdog = null; }
    }

    function initDuel() {
        document.getElementById('duel-btn').addEventListener('click', startDuelSearch);
        document.getElementById('cancel-duel-btn').addEventListener('click', () => {
            DuelClient.cancelMatch();
            DuelClient.disconnect();   // also leaves a match that formed at the same moment
            UI.showScreen('menu');
        });
        document.getElementById('forfeit-btn').addEventListener('click', confirmForfeit);
        document.getElementById('duel-again-btn').addEventListener('click', startDuelSearch);
        document.getElementById('duel-menu-btn').addEventListener('click', () => {
            DuelClient.disconnect();
            UI.showScreen('menu');
        });
        document.getElementById('challenge-btn').addEventListener('click', createChallenge);

        // Online-only parts: friend challenges and emoji reactions (the bot doesn't react)
        const online = DuelClient.isOnline();
        document.getElementById('duel-btn-label').textContent = online ? 'Duel a player' : 'Duel the bot';
        document.getElementById('challenge-btn').classList.toggle('hidden', !online);
        document.querySelector('.reaction-bar').classList.toggle('hidden', !online);

        // Duel answer input
        const duelInput  = document.getElementById('duel-input');
        const duelSubmit = document.getElementById('duel-submit-btn');

        function handleDuelSubmit() {
            if (_duelAwaiting) return;   // a double Enter would be graded against the next question
            const val = Questions.parseAnswer(duelInput.value);
            if (val === null) return;
            _duelAwaiting = true;
            DuelClient.submitAnswer(val);
            duelInput.value = '';
        }

        duelInput.addEventListener('keydown', e => { if (e.key === 'Enter') handleDuelSubmit(); });
        duelSubmit.addEventListener('click', handleDuelSubmit);

        // Socket event handlers
        DuelClient.on('connect_error', () => {
            DuelClient.disconnect();
            UI.showScreen('menu');
            UI.toast('Could not connect to the duel server. Please try again in a moment.');
        });

        DuelClient.on('duel_error', ({ message }) => {
            DuelClient.disconnect();
            UI.showScreen('menu');
            UI.toast(message);
        });

        DuelClient.on('searching', () => {
            setSearchText('Finding Opponent', 'Waiting for another player...');
            document.getElementById('duel-pre-search').classList.remove('hidden');
            document.getElementById('duel-pre-countdown').classList.add('hidden');
        });

        DuelClient.on('challenge_created', async ({ code }) => {
            const url = new URL(location.origin + location.pathname);
            url.searchParams.set('duel', code);
            url.searchParams.set('utm_source', 'share');
            url.searchParams.set('utm_campaign', 'duel');
            _challengeLink = url.toString();

            setSearchText('Waiting for your friend', 'Send them the link. It works without an account and stays valid for 10 minutes.');
            document.getElementById('challenge-btn').textContent = '🔗 Share invite link';
            // Not triggered by a tap, so mobile browsers may refuse; then the button does it
            await shareChallengeLink({ fromTap: false });
        });

        DuelClient.on('matched', ({ you, opponent, opponentIsBot, offline, playerIdx, firstQuestion, duration }) => {
            track('duel_matched', { opponent: opponentIsBot ? 'bot' : 'human' });
            _duelPlayerIdx = playerIdx;
            _duelDuration  = duration || 60;
            _duelVsBot     = !!opponentIsBot;

            const myName  = you || currentUsername || 'You';
            // The bot is named as one: a drawn BOT plate over the 🤖 that stays in the text
            const oppName = (opponentIsBot ? '<span class="bot-tag">🤖</span> ' : '') + escapeHtml(opponent);
            document.getElementById('duel-my-name').textContent  = myName;
            document.getElementById('duel-opp-name').innerHTML = oppName;
            document.getElementById('dr-my-name').textContent    = myName;
            document.getElementById('dr-opp-name').innerHTML   = oppName;
            document.getElementById('duel-opp-found').innerHTML = oppName;
            document.getElementById('duel-found-label').textContent =
                offline       ? 'Online duels are coming soon. Warm up against our bot!' :
                opponentIsBot ? 'Nobody online right now. Warm up against a bot!' :
                                'Opponent found!';
            UI.renderProblem(document.getElementById('duel-question'), firstQuestion.display);

            // Switch to countdown sub-phase
            document.getElementById('duel-pre-search').classList.add('hidden');
            document.getElementById('duel-pre-countdown').classList.remove('hidden');
            UI.focusHeading(document.getElementById('screen-duel'));
        });

        DuelClient.on('countdown', n => {
            const el = document.getElementById('duel-countdown-num');
            el.textContent = n === 0 ? 'GO!' : String(n);
            Sound.countdown(n);
        });

        DuelClient.on('duel_start', () => {
            // Reset HUD
            ['duel-my-score','duel-opp-score'].forEach(id => document.getElementById(id).textContent = '0');
            ['duel-my-correct','duel-opp-correct'].forEach(id => setCorrectCount(id, 0));
            _duelMyCorrect = 0;
            const fbReset = document.getElementById('duel-feedback');
            fbReset.textContent = ' ';
            fbReset.className   = 'feedback';
            document.getElementById('duel-timer').textContent = _duelDuration;
            document.getElementById('duel-clock').style.color = '';
            document.getElementById('duel-progress').style.width = '100%';
            _duelAwaiting = false;
            showDuelPhase('active');
            startDuelWatchdog();
            document.getElementById('duel-input').focus();
        });

        DuelClient.on('answer_result', ({ correct, correctAnswer, pointsEarned, multiplier, score, nextQuestion }) => {
            const input = document.getElementById('duel-input');
            const fb    = document.getElementById('duel-feedback');

            document.getElementById('duel-my-score').textContent = score;

            UI.flashCard(document.querySelector('#duel-active .question-card'), correct);
            if (correct) {
                const bonus = multiplier > 1 ? ` ×${multiplier}` : '';
                UI.setVerdict(fb, true, ` Correct +${pointsEarned}${bonus}`);
                input.classList.add('correct');
                setCorrectCount('duel-my-correct', ++_duelMyCorrect);
                Sound.correct();
            } else {
                // The problem is still on screen here; the next one comes after 160 ms
                UI.setVerdict(fb, false, UI.missText(correctAnswer, document.getElementById('duel-question').textContent));
                input.classList.add('wrong');
                Sound.wrong();
            }

            setTimeout(() => {
                if (nextQuestion) UI.renderProblem(document.getElementById('duel-question'), nextQuestion.display);
                input.className = '';
                // The verdict stays readable until the next answer is typed (AK-02.2)
                _duelAwaiting   = false;
                input.focus();
            }, 160);
        });

        DuelClient.on('opponent_update', ({ score, correct }) => {
            document.getElementById('duel-opp-score').textContent   = score;
            setCorrectCount('duel-opp-correct', correct);
            // Flash to show they answered
            const el = document.getElementById('duel-opp-score');
            el.style.color = 'var(--text)';
            setTimeout(() => el.style.color = '', 350);
        });

        DuelClient.on('timer_tick', ({ timeLeft }) => {
            _duelLastTick = Date.now();
            document.getElementById('duel-timer').textContent = timeLeft;
            document.getElementById('duel-clock').style.color = timeLeft <= 20 ? 'var(--led-red)' : '';
            document.getElementById('duel-progress').style.width = `${(timeLeft / _duelDuration) * 100}%`;
        });

        DuelClient.on('duel_end', ({ winner, reason, players }) => {
            track('duel_finished', {
                result: winner === -1 ? 'draw' : winner === _duelPlayerIdx ? 'win' : 'loss',
                reason,
                opponent: _duelVsBot ? 'bot' : 'human',
            });
            const me  = players[_duelPlayerIdx];
            const opp = players[1 - _duelPlayerIdx];

            document.getElementById('dr-my-score').textContent    = me.score;
            document.getElementById('dr-opp-score').textContent   = opp.score;
            setCorrectCount('dr-my-correct', me.correct);
            setCorrectCount('dr-opp-correct', opp.correct);

            const isTie  = winner === -1;
            const isWin  = winner === _duelPlayerIdx;
            const oppLeft = isWin && (reason === 'disconnect' || reason === 'forfeit');

            document.getElementById('duel-result-icon').textContent  = isTie ? '🤝' : isWin ? '🏆' : '💀';
            document.getElementById('duel-result-title').dataset.outcome = isTie ? 'tie' : isWin ? 'win' : 'loss';
            document.getElementById('duel-result-title').textContent =
                isTie ? 'Draw!' : oppLeft ? 'Opponent left. You win!' : isWin ? 'Victory!' : 'Defeat';

            showDuelPhase('result');
            UI.announce(`${document.getElementById('duel-result-title').textContent} ${me.score} to ${opp.score}.`);
            DuelClient.disconnect();
        });

        DuelClient.on('disconnect', reason => {
            if (reason === 'io client disconnect' || !duelScreenActive()) return;   // we left on purpose
            const phase = currentDuelPhase();
            if (phase === 'active') {
                showDuelProblem('⚠️', 'Disconnected');
            } else if (phase === 'searching') {
                UI.showScreen('menu');
                UI.toast('Lost connection to the duel server. Please try again.');
            }
        });

        DuelClient.on('match_cancelled', () => {
            DuelClient.disconnect();
            if (duelScreenActive()) UI.showScreen('menu');
        });

        DuelClient.on('reaction', ({ emoji }) => {
            spawnReaction(emoji);
        });

        document.querySelectorAll('.reaction-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                DuelClient.sendReaction(btn.dataset.emoji);
            });
        });
    }

    // Leave dialog for a running duel. The bot duel stands still meanwhile;
    // an online opponent can't be paused, so the dialog says so.
    let _duelPaused = false;

    async function confirmForfeit() {
        if (UI.isDialogOpen() || currentDuelPhase() !== 'active') return;
        _duelPaused = DuelClient.pause();
        document.getElementById('screen-duel').classList.toggle('paused', _duelPaused);
        const choice = await UI.dialog({
            title:     'Give up this duel?',
            body:      _duelPaused ? "You'll lose this duel. The clock is paused while you decide."
                                   : "You'll lose this duel. Your opponent keeps playing while you decide.",
            primary:   'Keep playing',
            secondary: 'Give up',
            danger:    true,
        });
        document.getElementById('screen-duel').classList.remove('paused');
        if (choice === 'secondary' && currentDuelPhase() === 'active') {
            _duelPaused = false;
            DuelClient.forfeit();
            UI.showScreen('menu');
            return;
        }
        if (_duelPaused) DuelClient.resume();
        _duelPaused = false;
        document.getElementById('duel-input').focus();
    }

    function setSearchText(title, sub) {
        document.getElementById('duel-search-title').textContent = title;
        document.getElementById('duel-search-sub').textContent   = sub;
    }

    function spawnReaction(emoji) {
        const overlay = document.getElementById('reaction-overlay');
        const el      = document.createElement('div');
        el.className  = 'reaction-float';
        el.textContent = emoji;
        el.style.left  = `${20 + Math.random() * 60}%`;
        el.style.top   = `${30 + Math.random() * 30}%`;
        overlay.appendChild(el);
        el.addEventListener('animationend', () => el.remove());
        setTimeout(() => el.remove(), 2200);   // in case the animation never runs (reduced motion)
    }

    function enterDuelSearch(title, sub) {
        armPlay();
        DuelClient.disconnect(); // clean up any previous connection
        _challengeLink = null;
        showDuelPhase('searching');
        setSearchText(title, sub);
        document.getElementById('challenge-btn').textContent = '🔗 Challenge a friend';
        document.getElementById('duel-pre-search').classList.remove('hidden');
        document.getElementById('duel-pre-countdown').classList.add('hidden');
        UI.showScreen('duel');
    }

    // Guests can duel too; signed-in players are identified by their token
    async function startDuelSearch() {
        enterDuelSearch('Finding Opponent', 'Waiting for another player...');
        track('duel_search_started');
        DuelClient.findMatch(await DB.getAccessToken(), settings.difficulty);
    }

    // ── Challenge links ───────────────────────────────────────────────────────

    let _challengeLink = null;

    async function createChallenge() {
        if (!DuelClient.isOnline()) return;
        if (_challengeLink) { await shareChallengeLink({ fromTap: true }); return; }
        DuelClient.createChallenge(await DB.getAccessToken(), settings.difficulty);
    }

    async function shareChallengeLink({ fromTap }) {
        if (!_challengeLink) return;
        const result = await shareOrCopy(
            `Can you beat me at mental math? ⚔️ Duel me on QuantQuiz: ${_challengeLink}`,
            { allowPrompt: fromTap },
        );
        const sub = document.getElementById('duel-search-sub');
        if (result === 'copied') {
            sub.textContent = 'Link copied! Send it to a friend. It works without an account and stays valid for 10 minutes.';
        } else if (result === 'failed' && !fromTap) {
            sub.textContent = 'Tap "Share invite link" to send it to a friend. No account needed, valid for 10 minutes.';
        }
    }

    // Opened via ?duel=CODE: join the friend's duel right away
    async function joinChallengeFromUrl() {
        const params = new URLSearchParams(location.search);
        const code   = params.get('duel');
        if (!code) return;

        params.delete('duel');
        const rest = params.toString();
        history.replaceState(null, '', location.pathname + (rest ? `?${rest}` : ''));

        if (!DuelClient.isOnline()) {
            UI.toast('Online duels are coming soon! Until then, tap "Duel the bot".');
            return;
        }

        enterDuelSearch('Joining duel', 'Connecting to your friend...');
        track('duel_search_started', { via: 'challenge' });
        DuelClient.joinChallenge(await DB.getAccessToken(), code.slice(0, 12));
    }

    // Web Share API with clipboard fallback → 'shared' | 'copied' | 'failed'.
    // allowPrompt: as a last resort show the text in a copy dialog (only after a tap).
    async function shareOrCopy(text, { allowPrompt = true } = {}) {
        const shared = await Platform.share({ text });   // share sheet of the browser or the phone
        if (shared === 'shared') return 'shared';
        if (shared === 'cancelled') return 'failed';      // user closed the share sheet
        return copyText(text, { allowPrompt });
    }

    // Clipboard, else (after a tap) the text in a copy dialog → 'copied' | 'failed'
    async function copyText(text, { allowPrompt = true } = {}) {
        try {
            await navigator.clipboard.writeText(text);
            return 'copied';
        } catch {
            if (allowPrompt) return (await showCopyDialog(text)) ? 'copied' : 'failed';
            return 'failed';
        }
    }

    // Last resort when sharing and the clipboard API both fail: the text in a
    // selectable field with a Copy button. Resolves true once it was copied.
    async function showCopyDialog(text) {
        let copied = false;
        const select = field => { field.focus(); field.select(); field.setSelectionRange(0, field.value.length); };
        await UI.dialog({
            title:     'Copy this',
            body:      `<label for="copy-field" class="sr-only">Text to copy</label>` +
                       `<textarea id="copy-field" class="copy-field" readonly>${escapeHtml(text)}</textarea>` +
                       `<span id="copy-hint" aria-live="polite"></span>`,
            primary:   'Copy',
            secondary: 'Close',
            onOpen:    overlay => select(overlay.querySelector('#copy-field')),
            onPrimary: () => {
                const field = document.getElementById('copy-field');
                select(field);
                try { copied = document.execCommand('copy'); } catch { copied = false; }
                navigator.clipboard?.writeText(text).then(() => { copied = true; }).catch(() => {});
                if (!copied) {
                    document.getElementById('copy-hint').textContent = 'Select the text and copy it with your device.';
                    return false;   // stay open so the text can be copied by hand
                }
            },
        });
        return copied;   // callers show their own "Copied" feedback
    }

    // ── History ───────────────────────────────────────────────────────────────

    function showHistory() {
        UI.renderHistory(loadHistory());
        UI.showScreen('history');
    }

    function initHistory() {
        document.getElementById('history-back').addEventListener('click', () => UI.showScreen('menu'));
    }

    // ── Share ─────────────────────────────────────────────────────────────────

    const DIFF_NAMES = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

    // Link back to the app, tagged so shares show up in analytics
    function shareLink(mode) {
        const url = new URL(location.origin + location.pathname);
        url.searchParams.set('utm_source', 'share');
        url.searchParams.set('utm_campaign', mode);
        return url.toString();
    }

    // Wordle-style result text, e.g.
    // "QuantQuiz Daily Oct 5 · 18/20 ✅ · 42s · 🔥 Streak 5\n🟩🟩🟥…\nBeat me: <link>"
    function buildShareText(state, elapsed) {
        const answered = state.correct + state.wrong;
        const acc      = answered ? Math.round((state.correct / answered) * 100) : 0;
        const secs     = Math.round(parseFloat(elapsed));
        const diff     = DIFF_NAMES[state.difficulty] ?? '';
        let line;

        if (state.mode === 'daily') {
            const name  = state.practiceSet ? 'Practice daily' : 'Daily';
            const parts = [`QuantQuiz ${name} ${Daily.getDateLabel()}`, `${state.correct}/${state.totalQuestions} ✅`, `${secs}s`];
            if (currentStreak > 0) parts.push(`🔥 Streak ${currentStreak}`);
            const squares = state.answeredQuestions.map(q => q.correct ? '🟩' : '🟥');
            const rows = [];
            for (let i = 0; i < squares.length; i += 10) rows.push(squares.slice(i, i + 10).join(''));
            line = [parts.join(' · '), ...rows].join('\n');
        } else if (state.mode === 'sprint') {
            line = `QuantQuiz Sprint (${diff}) · ${state.correct}/10 ✅ in ${parseFloat(elapsed).toFixed(1)}s`;
        } else if (state.mode === 'classic') {
            line = `QuantQuiz ${state.totalTime}s (${diff}) · ${state.score} pts · ${state.correct} ✅ · ${acc}%`;
        } else {
            line = `QuantQuiz ${state.mode === 'zen' ? 'Zen' : 'Community'} · ${state.correct} ✅ · ${acc}%`;
        }
        return `${line}\nBeat me: ${shareLink(state.mode)}`;
    }

    // Facts for the image card (js/share-card.js); same numbers as the text
    function buildCardData(state, elapsed) {
        const answered = state.correct + state.wrong;
        const acc      = answered ? Math.round((state.correct / answered) * 100) : 0;
        const secs     = parseFloat(elapsed);
        const diff     = (DIFF_NAMES[state.difficulty] ?? '').toLowerCase();
        const host     = new URL(shareLink(state.mode)).host;
        const streak   = currentStreak > 0 ? [['Day streak', String(currentStreak)]] : [];
        const grid     = state.answeredQuestions.map(q => q.correct);

        switch (state.mode) {
            case 'daily':
                return { title: state.practiceSet ? 'Practice daily' : 'Daily challenge', date: Daily.getDateLabel(),
                         headline: `${state.correct}/${state.totalQuestions}`, headlineLabel: 'correct',
                         stats: [['Time', `${Math.round(secs)}s`], ['Accuracy', `${acc}%`], ...streak], grid, host };
            case 'sprint':
                return { title: `Sprint, ${diff}`, date: '10 questions',
                         headline: `${secs.toFixed(1)}s`, headlineLabel: `${state.correct} of 10 correct`,
                         stats: [['Accuracy', `${acc}%`], ['Best streak', String(state.bestStreak)], ...streak], grid, host };
            case 'classic':
                return { title: `Classic, ${diff}`, date: `${state.totalTime} seconds`,
                         headline: String(state.score), headlineLabel: 'points',
                         stats: [['Correct', String(state.correct)], ['Accuracy', `${acc}%`], ...streak], grid: null, host };
            default:
                return { title: state.mode === 'zen' ? 'Zen' : 'Community problems', date: null,
                         headline: String(state.correct), headlineLabel: 'correct answers',
                         stats: [['Accuracy', `${acc}%`], ['Best streak', String(state.bestStreak)]], grid: null, host };
        }
    }

    // Rendered ahead of the tap: iOS only opens the share sheet right after a tap
    function prepareShareCard() {
        const result = lastResult;
        if (!result) return;
        result.cardFile = null;
        ShareCard.render(buildCardData(result.state, result.elapsed))
            .then(blob => {
                if (blob && lastResult === result) {
                    result.cardFile = new File([blob], 'quantquiz-result.png', { type: 'image/png' });
                }
            })
            .catch(() => { /* text sharing still works */ });
    }

    function initShare() {
        const btn = document.getElementById('share-btn');
        btn.addEventListener('click', async () => {
            if (!lastResult) return;
            const text = buildShareText(lastResult.state, lastResult.elapsed);
            const file = lastResult.cardFile;
            track('share_clicked', { mode: lastResult.state.mode, image: !!file });

            // The card as an image where the share sheet takes files, else the text alone
            const shared = await Platform.share({ text, file });
            if (shared !== 'unavailable') return;   // shared, or the sheet was closed
            const result = await copyText(text);
            if (result === 'copied') {
                btn.innerHTML = withMarks('Copied! ✓');
                setTimeout(() => { btn.innerHTML = SHARE_LABEL; }, 2000);
            }
        });
    }

    // Daily results put Share front and centre; Play Again only leads back to the menu there
    // Play Again names the target when there is a best still to beat
    function updateResultButtons(mode, bestToBeat) {
        const isDaily = mode === 'daily';
        const share   = document.getElementById('share-btn');
        share.classList.toggle('btn-primary',   isDaily);
        share.classList.toggle('btn-secondary', !isDaily);
        share.innerHTML = SHARE_LABEL;
        const again = document.getElementById('play-again-btn');
        again.classList.toggle('hidden', isDaily || mode === 'community');   // one list each, no replay
        again.textContent = bestToBeat === null || mode === 'zen' ? 'Play again'
                          : mode === 'sprint' ? `Play again · beat ${bestToBeat}s`
                          :                     `Play again · beat ${bestToBeat}`;
    }

    // ── Profile modal ─────────────────────────────────────────────────────────

    function initProfileModal() {
        const close = () => document.getElementById('profile-modal').classList.remove('active');
        document.getElementById('profile-close-btn').addEventListener('click', close);
        document.getElementById('account-btn').addEventListener('click', () => {
            if (currentUser) showProfile(currentUsername);
        });
        document.getElementById('profile-delete-btn').addEventListener('click', () => {
            close();
            confirmDeleteAccount();
        });
    }

    // Account deletion (WP3.3): two steps, keeping the account is the main button
    async function confirmDeleteAccount() {
        if (!currentUser) return;
        const choice = await UI.dialog({
            title:     'Delete your account?',
            body:      'Your account, scores, XP and streaks are deleted for good and your username becomes free. ' +
                       'This cannot be undone.',
            primary:   'Keep my account',
            secondary: 'Delete account',
            danger:    true,
        });
        if (choice !== 'secondary') return;
        try {
            await DB.deleteAccount();
            UI.toast('Your account has been deleted.');
        } catch (e) {
            UI.toast(e?.message === 'timeout'
                ? "No answer from the server: your account may already be deleted. You're signed out on this device."
                : "Couldn't delete your account. Check your connection and try again.");
        }
    }

    async function showProfile(username) {
        const own = !!currentUser && username === currentUsername;
        document.getElementById('profile-delete-btn').classList.toggle('hidden', !own);
        // Reporting a name (WP3.5): a mail to the contact address; the owner renames by hand
        const report = document.getElementById('profile-report-link');
        const address = report.getAttribute('href').replace(/^mailto:/, '').split('?')[0];
        report.href = `mailto:${address}?subject=${encodeURIComponent('Report username: ' + username)}` +
                      `&body=${encodeURIComponent('Why this name should be changed: ')}`;
        report.classList.toggle('hidden', own);
        document.getElementById('profile-username').textContent = username;
        document.getElementById('profile-xp').textContent      = '...';
        document.getElementById('profile-streak').textContent  = '...';
        document.getElementById('profile-longest').textContent = '...';
        document.getElementById('profile-rank').innerHTML      = '';
        document.getElementById('profile-modal').classList.add('active');

        const data = await DB.getUserProfileByUsername(username);
        if (!data) return;

        const rank = getRankForXP(data.total_xp ?? 0);
        document.getElementById('profile-xp').textContent      = data.total_xp ?? 0;
        document.getElementById('profile-streak').textContent  = data.current_streak ?? 0;
        document.getElementById('profile-longest').textContent = data.longest_streak ?? 0;
        document.getElementById('profile-rank').innerHTML =
            `<span class="rank-badge ${rank.cls}">${rank.name}</span>`;
    }

    // ── Submit Problem ────────────────────────────────────────────────────────

    function initSubmitProblem() {
        const modal  = document.getElementById('submit-modal');
        const aInput = document.getElementById('submit-a');
        const bInput = document.getElementById('submit-b');
        const prev   = document.getElementById('submit-preview-ans');
        const msgEl  = document.getElementById('submit-msg');

        function updatePreview() {
            const a = parseInt(aInput.value, 10);
            const b = parseInt(bInput.value, 10);
            prev.textContent = (!isNaN(a) && !isNaN(b)) ? `= ${a * b}` : '= ?';
        }
        aInput.addEventListener('input', updatePreview);
        bInput.addEventListener('input', updatePreview);

        document.getElementById('submit-problem-btn').addEventListener('click', () => {
            if (!currentUser) { openAuthModal(); return; }
            aInput.value = ''; bInput.value = ''; prev.textContent = '= ?'; msgEl.textContent = '';
            modal.classList.add('active');
            aInput.focus();
        });

        document.getElementById('submit-close-btn').addEventListener('click', () => modal.classList.remove('active'));

        document.getElementById('submit-confirm-btn').addEventListener('click', async () => {
            const a = parseInt(aInput.value, 10);
            const b = parseInt(bInput.value, 10);
            if (isNaN(a) || isNaN(b) || a < 2 || b < 2 || a > 999 || b > 999) {
                msgEl.style.color = 'var(--miss-ink)';
                msgEl.textContent = 'Both numbers must be between 2 and 999.';
                return;
            }
            msgEl.style.color = 'var(--ink-muted)';
            msgEl.textContent = 'Submitting...';
            try {
                await DB.submitCommunityQuestion(a, b);
                msgEl.style.color = 'var(--hit-ink)';
                msgEl.innerHTML = withMarks('Submitted! It will appear after review ✓');
                setTimeout(() => modal.classList.remove('active'), 1800);
            } catch (e) {
                msgEl.style.color = 'var(--miss-ink)';
                msgEl.textContent = NETWORK_ERROR.test(e?.message ?? '') ? NO_CONNECTION : e.message;
            }
        });
    }

    // ── Leaving a running round ───────────────────────────────────────────────
    // Practice rounds: the clock pauses while the dialog is open and resumes with the
    // exact time that was left. Ranked rounds: the server times the round, so the clock
    // keeps running and the dialog says so. "Keep playing" is the main action.

    async function confirmLeaveRound() {
        if (UI.isDialogOpen() || !Game.isRunning()) return;
        const ranked = Game.snapshot().ranked;
        Game.pause();                                   // no-op for ranked rounds
        const screen = document.getElementById('screen-game');
        screen.classList.add('paused');
        const daily = settings.mode === 'daily';
        const clock = ranked ? 'Ranked round: the clock keeps running.' : 'The clock is paused while you decide.';
        const choice = await UI.dialog({
            title:     daily ? 'Quit the daily challenge?' : 'Leave this round?',
            body:      daily ? `<span class="warn">Today's attempt will be used up. The next daily starts in ${timeToNextDaily()}.</span> ${clock}`
                             : settings.mode === 'zen' ? 'Your practice session ends without a result. Tap Finish to see how you did.'
                             : `This round won't count. ${clock}`,
            primary:   'Keep playing',
            secondary: 'Give up',
            danger:    true,
        });
        screen.classList.remove('paused');
        if (!Game.isRunning()) return;                  // a ranked round ran out while the dialog was open
        if (choice === 'secondary') {
            session = null;
            Game.stop();
            stopTimers();
            UI.showScreen('menu');
            refreshBest();
            return;
        }
        Game.resume();
        document.getElementById('answer-input').focus();
    }

    // Zen ends when the player says so, with the full result screen (WP2.2)
    function finishZen() {
        if (settings.mode !== 'zen' || UI.isDialogOpen()) return;
        const state = Game.finish();   // null if the round already ended: one result only
        if (!state) return;
        stopTimers();
        finishGame(state);
    }

    // ── App or tab in the background (WP2.3) ──────────────────────────────────
    // Practice rounds and bot duels pause behind their leave dialog, so the player
    // comes back to "Keep playing". Ranked rounds keep running: the server keeps the
    // time (E12); a classic round that ran out meanwhile ends on the next clock tick.

    function pauseForBackground() {
        const active = document.querySelector('.screen.active')?.id;
        if (active === 'screen-game' && Game.isRunning() && !Game.snapshot().ranked) confirmLeaveRound();
        else if (active === 'screen-duel' && currentDuelPhase() === 'active') confirmForfeit();
    }

    function initBackground() {
        Platform.onBackground(pauseForBackground);   // tab hidden, or the app sent to the background
    }

    // ── Browser back / swipe back during play ─────────────────────────────────
    // Starting a round or duel pushes one history entry. Back then lands on
    // popstate instead of leaving the page: a running round or duel opens the
    // leave dialog (and the entry is pushed again), a duel search is cancelled.
    // Back on the menu or results the entry is removed again (leavePlay).

    const PLAY_STATE = 'qq-play';
    let ignorePop = false;

    function armPlay() {
        if (history.state?.qq !== PLAY_STATE) history.pushState({ qq: PLAY_STATE }, '');
    }

    function leavePlay() {
        if (history.state?.qq !== PLAY_STATE) return;
        ignorePop = true;
        history.back();
    }

    function initBackButton() {
        // Every screen starts at the top (UI.showScreen). With the default 'auto', our own
        // back() on the results restored the menu's scroll offset from before the round, and
        // the results opened scrolled down on short phones (B-53)
        if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
        document.addEventListener('screenchange', e => {
            if (e.detail === 'menu' || e.detail === 'results') leavePlay();
        });

        window.addEventListener('popstate', () => {
            const active = document.querySelector('.screen.active')?.id;
            if (ignorePop) {
                ignorePop = false;
                // A new round started before our own back() landed: arm again
                if (active === 'screen-game' || active === 'screen-duel') armPlay();
                return;
            }

            // On the round's screen back never leaves it: countdown, loading the problems
            // and the running round keep their history entry (review M1, spec §3)
            if (active === 'screen-game') {
                armPlay();
                confirmLeaveRound();   // no-op during the countdown and while the problems load
                return;
            }
            if (active === 'screen-duel') {
                const phase = currentDuelPhase();
                if (phase === 'active') { armPlay(); confirmForfeit(); return; }
                if (phase === 'searching') DuelClient.cancelMatch();
                DuelClient.disconnect();
                UI.showScreen('menu');
            }
        });
    }

    // ── Android back button (app) ─────────────────────────────────────────────
    // A dialog closes first. During a round or duel back works like the browser's back
    // (popstate above: leave dialog, search cancelled). Other screens lead to the menu,
    // and back on the menu sends the app to the background.

    function handleAppBack() {
        const overlay = document.querySelector('.modal-overlay.active');
        if (overlay) {
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            return;
        }
        const active = document.querySelector('.screen.active')?.id;
        if (active === 'screen-menu') { Platform.minimize(); return; }
        if ((active === 'screen-game' || active === 'screen-duel') && history.state?.qq === PLAY_STATE) {
            history.back();
            return;
        }
        // Without the history entry a round is still never left behind the menu (review M1):
        // it asks first, like the Quit button
        if (active === 'screen-game') { armPlay(); confirmLeaveRound(); return; }
        if (active === 'screen-duel' && currentDuelPhase() === 'active') { armPlay(); confirmForfeit(); return; }
        if (active === 'screen-results') { document.getElementById('menu-btn').click(); return; }
        if (active === 'screen-duel') DuelClient.disconnect();
        UI.showScreen('menu');
    }

    // ── Navigation ────────────────────────────────────────────────────────────

    function initNav() {
        document.getElementById('quit-btn').addEventListener('click', confirmLeaveRound);
        document.getElementById('finish-btn').addEventListener('click', finishZen);
        document.getElementById('play-again-btn').addEventListener('click', () => {
            // Don't allow replay of daily or community
            if (settings.mode === 'daily' || settings.mode === 'community') { UI.showScreen('menu'); return; }
            startGame();
        });
        document.getElementById('menu-btn').addEventListener('click', () => {
            UI.showScreen('menu');
            refreshBest();
        });
    }

    // ── Utilities ─────────────────────────────────────────────────────────────

    function stopTimers() {
        if (classicTimer) { clearInterval(classicTimer); classicTimer = null; }
        if (zenTimer)     { clearInterval(zenTimer);     zenTimer     = null; }
    }

    // ── Init ──────────────────────────────────────────────────────────────────

    async function init() {
        UI.mountNumpads();
        UI.initDialogs();
        UI.initAppDialog();
        UI.initPressedState();
        initMenu();
        initAnswerInput();
        initNav();
        initBackButton();
        Platform.onBackButton(handleAppBack);
        initBackground();
        initAuth();
        initLeaderboard();
        initDuel();
        initServiceWorker();
        initHistory();
        initSubmitProblem();
        initShare();
        initProfileModal();
        loadGuestDaily();   // replaced by the account's state once a signed-in user arrives
        refreshMenu();
        updateRankBadge(currentXP);
        updateDailyButton();
        refreshBest();
        UI.showScreen('menu');
        // The signed-in user (if any) arrives via onAuthChange → loadUser
        joinChallengeFromUrl();
    }

    return { init };
})();

// In the app the local data backup is put back first (Platform.ready); on the web it is immediate
document.addEventListener('DOMContentLoaded', () => { Platform.ready().then(App.init); });
