/**
 * duel-client.js — Frontend Socket.io wrapper for duels.
 * Keeps all socket logic out of main.js.
 *
 * With DUELS_ONLINE = false (config.js) it never touches the duel server;
 * duels run against BotDuel in the browser, which emits the same events.
 */
const DuelClient = (() => {

    const SERVER = typeof DUEL_SERVER_URL !== 'undefined'
        ? DUEL_SERVER_URL
        : 'http://localhost:3001';

    const ONLINE = typeof DUELS_ONLINE === 'undefined' || DUELS_ONLINE === true;

    let socket    = null;
    let handlers  = {};
    let loading   = null;

    // socket.io is only needed for online duels: loaded on the first connect. In 1.0 that never
    // happens, on the web or in the app, because DUELS_ONLINE is false. Duels going online in
    // the app later need socket.io in js/vendor/ instead of the CDN (D-048)
    const SOCKET_IO_SRC = 'https://cdn.jsdelivr.net/npm/socket.io-client@4/dist/socket.io.min.js';
    function loadSocketIo() {
        if (typeof io !== 'undefined') return Promise.resolve();
        loading = loading || new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = SOCKET_IO_SRC;
            script.onload = resolve;
            script.onerror = () => { loading = null; reject(new Error('socket.io did not load')); };
            document.head.appendChild(script);
        });
        return loading;
    }

    function on(event, fn) { handlers[event] = fn; }

    function _dispatch(event, data) {
        if (handlers[event]) handlers[event](data);
    }

    function isOnline() { return ONLINE; }

    // Resolves once a socket exists (connected or still connecting); a library that
    // does not load ends as connect_error, like a server that does not answer
    async function connect() {
        if (!ONLINE || socket?.connected) return;
        try { await loadSocketIo(); } catch (err) { _dispatch('connect_error', err); throw err; }
        if (socket?.connected) return;

        // Default transports: starts with HTTP long-polling and upgrades to
        // WebSocket, so it also works on networks that block WebSockets.
        socket = io(SERVER, { reconnection: false });

        const events = [
            'searching', 'matched', 'countdown', 'duel_start',
            'answer_result', 'opponent_update', 'timer_tick',
            'duel_end', 'match_cancelled', 'reaction', 'duel_error',
            'challenge_created',
        ];
        events.forEach(e => socket.on(e, data => _dispatch(e, data)));

        socket.on('connect_error', err    => _dispatch('connect_error', err));
        socket.on('disconnect',    reason => _dispatch('disconnect', reason));
    }

    function disconnect() {
        BotDuel.stop();
        socket?.disconnect();
        socket = null;
        // handlers are kept — they were registered once during init
    }

    // token = Supabase access token (null for guests); the server derives the name from it
    function findMatch(token, difficulty) {
        if (!ONLINE) { BotDuel.start(difficulty, _dispatch); return; }
        connect().then(() => socket.emit('find_match', { token, difficulty }), () => {});
    }

    function createChallenge(token, difficulty) {
        if (!ONLINE) return;
        connect().then(() => socket.emit('create_challenge', { token, difficulty }), () => {});
    }

    function joinChallenge(token, code) {
        if (!ONLINE) return;
        connect().then(() => socket.emit('join_challenge', { token, code }), () => {});
    }

    function cancelMatch() {
        BotDuel.stop();
        socket?.emit('cancel_match');
    }

    function submitAnswer(answer) {
        if (!ONLINE) { BotDuel.submitAnswer(answer); return; }
        socket?.emit('submit_answer', { answer });
    }

    function forfeit() {
        if (!ONLINE) { BotDuel.forfeit(); return; }
        socket?.emit('forfeit');
        disconnect();
    }

    // Only the bot can wait: an online opponent keeps playing, so these do
    // nothing there. Returns whether the duel is now paused.
    function pause()  { if (ONLINE) return false; BotDuel.pause(); return true; }
    function resume() { if (!ONLINE) BotDuel.resume(); }

    // The bot doesn't react to emojis
    function sendReaction(emoji) { socket?.emit('send_reaction', { emoji }); }

    return {
        on, isOnline, connect, disconnect, findMatch, createChallenge, joinChallenge,
        cancelMatch, submitAnswer, forfeit, sendReaction, pause, resume,
    };
})();
