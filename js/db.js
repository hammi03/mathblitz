/**
 * db.js — All Supabase operations: auth, game sessions, leaderboard, daily.
 * Scores, XP and streaks are computed server-side (see supabase-security.sql).
 */

// Also false when the supabase-js script did not load (CDN down, blocked): the app then
// runs as a guest instead of failing on load and leaving DB undefined.
const SUPABASE_CONFIGURED =
    typeof SUPABASE_URL !== 'undefined' &&
    /** @type {string} */ (SUPABASE_URL) !== 'YOUR_PROJECT_URL' &&
    typeof window.supabase?.createClient === 'function';

// Read before the client starts: it handles and then clears the link's
// #access_token…&type=recovery (or #error=… for an expired link) on its own.
const AUTH_LINK = (() => {
    const params = new URLSearchParams(location.hash.slice(1) + '&' + location.search.slice(1));
    return {
        recovery: params.get('type') === 'recovery',
        error:    params.get('error_code') || params.get('error') || null,
    };
})();

const _client = SUPABASE_CONFIGURED
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
    : null;

const DB = (() => {

    // A request without an answer (dead connection, a server waking up) must not hold
    // up a round: after this the caller treats it as failed.
    const TIMEOUT_MS = 8000;

    function withTimeout(request, ms = TIMEOUT_MS) {
        let timer;
        const timeout = new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('timeout')), ms);
        });
        return Promise.race([request, timeout]).finally(() => clearTimeout(timer));
    }

    // ── Auth ──────────────────────────────────────────────────────────────────

    async function signUp(email, password, username) {
        if (!_client) throw new Error('Supabase not configured');
        const { data, error } = await withTimeout(_client.auth.signUp({
            email, password, options: { data: { username } },
        }));
        if (error) throw error;
        return data;
    }

    async function signIn(email, password) {
        if (!_client) throw new Error('Supabase not configured');
        const { data, error } = await withTimeout(_client.auth.signInWithPassword({ email, password }));
        if (error) throw error;
        return data;
    }

    // Sends the reset email. Supabase answers the same whether or not the
    // address has an account, so the caller can't (and shouldn't) tell.
    async function requestPasswordReset(email) {
        if (!_client) throw new Error('Supabase not configured');
        // The website gets the link back on its own address, the app through its URL scheme
        const redirectTo = NATIVE_APP ? APP_AUTH_LINK : location.origin + '/';
        const { error } = await withTimeout(_client.auth.resetPasswordForEmail(email, { redirectTo }));
        if (error) throw error;
    }

    // A link that opened the app (de.aziz.quantquiz://auth#access_token=…&type=recovery):
    // on the website supabase-js reads the same from the address bar by itself.
    // → { recovery, error }; with tokens the user is signed in afterwards.
    async function openAuthLink(url) {
        const at = url.indexOf('#') >= 0 ? url.indexOf('#') : url.indexOf('?');
        const params = new URLSearchParams(at >= 0 ? url.slice(at + 1) : '');
        const error = params.get('error_code') || params.get('error');
        if (error) return { recovery: false, error };
        const access_token  = params.get('access_token');
        const refresh_token = params.get('refresh_token');
        if (!_client || !access_token || !refresh_token) return { recovery: false, error: null };
        const { error: sessionError } = await withTimeout(_client.auth.setSession({ access_token, refresh_token }));
        // A network failure is "offline", not a bad link (supabase-js: AuthRetryableFetchError)
        if (sessionError) return { recovery: false, error: sessionError.name === 'AuthRetryableFetchError' ? 'offline' : (sessionError.message || 'session') };
        return { recovery: params.get('type') === 'recovery', error: null };
    }

    // After the reset link the user is signed in with a recovery session
    async function updatePassword(password) {
        if (!_client) throw new Error('Supabase not configured');
        const { data, error } = await withTimeout(_client.auth.updateUser({ password }));
        if (error) throw error;
        return data;
    }

    // Deletes the signed-in player's account and everything stored with it (WP3.3);
    // the session on this device is dropped afterwards, the user no longer exists.
    async function deleteAccount() {
        if (!_client) throw new Error('Supabase not configured');
        const { error } = await withTimeout(_client.rpc('delete_account')).catch(async e => {
            // No answer: the account may be gone already, so the session ends here too
            if (e?.message === 'timeout') await endSession('local');
            throw e;
        });
        if (error) throw error;
        await endSession('local');
    }

    async function signOut() {
        if (!_client) return;
        await endSession('global');
    }

    // The server is told when it answers. Without an answer (offline, server down) the
    // session is dropped on this device anyway: signing out must always work (WP3.7).
    async function endSession(scope) {
        const { error } = await withTimeout(_client.auth.signOut({ scope })).catch(e => ({ error: e }));
        if (!error) return;
        try { localStorage.removeItem(_client.auth.storageKey); } catch { /* private mode */ }
        _authListeners.forEach(cb => setTimeout(() => cb('SIGNED_OUT', null), 0));
    }

    async function getUser() {
        if (!_client) return null;
        const { data: { user } } = await _client.auth.getUser();
        return user;
    }

    async function getProfile(userId) {
        if (!_client) return null;
        const { data } = await _client
            .from('profiles')
            .select('*')
            .eq('id', userId)
            .single();
        return data;
    }

    const _authListeners = [];

    function onAuthChange(callback) {
        if (!_client) return { data: { subscription: { unsubscribe: () => {} } } };
        _authListeners.push(callback);
        return _client.auth.onAuthStateChange((event, session) => {
            // Deferred: awaiting Supabase calls inside this callback can deadlock the auth client
            setTimeout(() => callback(event, session?.user ?? null), 0);
        });
    }

    async function getAccessToken() {
        if (!_client) return null;
        const { data } = await _client.auth.getSession();
        return data.session?.access_token ?? null;
    }

    async function isUsernameAvailable(username) {
        if (!_client) return true;
        const { data, error } = await withTimeout(_client.rpc('username_available', { p_username: username }));
        if (error) return true;   // let the signup trigger decide
        return data;
    }

    // ── Games — questions and scoring happen server-side ──────────────────────

    function toQuestions(raw) {
        return raw.map(q => ({ display: `${q.a} × ${q.b}`, answer: q.a * q.b }));
    }

    async function startGame(mode, difficulty, timeLimit) {
        if (!_client) throw new Error('Supabase not configured');
        const { data, error } = await withTimeout(_client.rpc('start_game', {
            p_mode: mode, p_difficulty: difficulty, p_time_limit: timeLimit,
        }));
        if (error) throw error;
        return { sessionId: data.session_id, questions: toQuestions(data.questions) };
    }

    async function startDaily() {
        if (!_client) throw new Error('Supabase not configured');
        const { data, error } = await withTimeout(_client.rpc('start_daily'));
        if (error) throw error;
        return { sessionId: data.session_id, questions: toQuestions(data.questions) };
    }

    // Returns { ok, reason?, score, correct, wrong, elapsed, old_xp, total_xp, current_streak, ... }
    async function submitGame(sessionId, answers) {
        if (!_client) throw new Error('Supabase not configured');
        const MAX_INT = 2147483647;
        const { data, error } = await withTimeout(_client.rpc('submit_game', {
            p_session: sessionId,
            p_answers: answers.map(a => Math.abs(a) > MAX_INT ? -1 : a),
        }));
        if (error) throw error;
        return data;
    }

    // ── Daily challenge ───────────────────────────────────────────────────────

    // Today's 20 problems, the same set start_daily hands to signed-in players (E6).
    // For guests: nothing is scored or stored on the server.
    async function getDailyQuestions() {
        if (!_client) throw new Error('Supabase not configured');
        const { data, error } = await withTimeout(_client.rpc('get_daily_questions'));
        if (error) throw error;
        return { date: data.date, questions: toQuestions(data.questions) };
    }

    async function getDailyLeaderboard(date, limit = 25) {
        if (!_client) return [];
        const { data, error } = await withTimeout(_client
            .from('daily_scores')
            .select('score, elapsed_seconds, correct, wrong, best_streak, profiles(username)')
            .eq('date', date)
            .not('completed_at', 'is', null)
            .order('score', { ascending: false })
            .order('elapsed_seconds', { ascending: true })
            .limit(limit));
        if (error) throw error;
        return (data ?? []).map(r => ({ ...r, username: r.profiles?.username }));
    }

    // True once the user has *started* today's daily (one attempt per day)
    async function hasUserCompletedDaily(userId, date) {
        if (!_client || !userId) return false;
        const { data } = await _client
            .from('daily_scores')
            .select('id')
            .eq('user_id', userId)
            .eq('date', date)
            .maybeSingle();
        return !!data;
    }

    // ── Community questions ───────────────────────────────────────────────────

    async function getCommunityQuestions(count = 20) {
        if (!_client) return [];
        const { data, error } = await withTimeout(_client
            .from('community_questions')
            .select('question_text, answer')
            .eq('approved', true)
            .order('created_at', { ascending: false })
            .limit(200));
        if (error) throw error;
        const qs = (data ?? []).map(q => ({ display: q.question_text, answer: q.answer }));
        for (let i = qs.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [qs[i], qs[j]] = [qs[j], qs[i]];
        }
        return qs.slice(0, count);
    }

    async function submitCommunityQuestion(a, b) {
        if (!_client) throw new Error('Supabase not configured');
        const { error } = await withTimeout(_client.rpc('submit_community_question', { p_a: a, p_b: b }));
        if (error) throw error;
    }

    // ── Global leaderboard ────────────────────────────────────────────────────

    async function getLeaderboard(mode, difficulty, timeLimit, limit = 25) {
        if (!_client) return [];
        const { data, error } = await withTimeout(_client.rpc('get_leaderboard', {
            p_mode: mode, p_difficulty: difficulty, p_time_limit: timeLimit, p_limit: limit,
        }));
        if (error) throw error;
        return data ?? [];
    }

    async function getGlobalLeaderboard(limit = 25) {
        if (!_client) return [];
        const { data, error } = await withTimeout(_client
            .from('profiles')
            .select('username, total_xp, current_streak, longest_streak')
            .order('total_xp', { ascending: false })
            .limit(limit));
        if (error) throw error;
        return data ?? [];
    }

    async function getUserProfileByUsername(username) {
        if (!_client) return null;
        const { data } = await _client
            .from('profiles')
            .select('username, total_xp, current_streak, longest_streak')
            .eq('username', username)
            .maybeSingle();
        return data;
    }

    return {
        isConfigured: SUPABASE_CONFIGURED,
        signUp, signIn, signOut, deleteAccount, getUser, getProfile, onAuthChange,
        requestPasswordReset, updatePassword, authLink: AUTH_LINK, openAuthLink,
        getAccessToken, isUsernameAvailable,
        startGame, startDaily, submitGame,
        getDailyQuestions, getDailyLeaderboard, hasUserCompletedDaily,
        getLeaderboard, getGlobalLeaderboard, getUserProfileByUsername,
        getCommunityQuestions, submitCommunityQuestion,
    };
})();
