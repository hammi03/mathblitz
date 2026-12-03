/**
 * usernames.js — Username rules (WP3.5, App Store guideline 1.2).
 * The server decides (supabase/migrations/…_username_filter.sql: sign-up trigger and
 * username_available); this copy only gives an immediate message in the sign-up form.
 * tests/usernames.test.js keeps both lists identical.
 */
const Usernames = (() => {

    const FORMAT = /^[A-Za-z0-9_]{3,20}$/;

    // Matched anywhere in the name. Stems that hit common names are left out on purpose
    // ("nazi": Nazir, "twat": Atwater, "wank": Swanky); accepted false positives such as
    // Scunthorpe or Yoshitaka are listed in tests/usernames.test.js (D-020).
    const BLOCKED = Object.freeze([
        'fuck', 'shit', 'cunt', 'bitch', 'nigg', 'faggot', 'retard', 'whore', 'slut', 'porn',
        'penis', 'vagina', 'pussy', 'bastard', 'hitler', 'siegheil',
        'fotze', 'hurensohn', 'wichser', 'schlampe', 'missgeburt', 'arschloch', 'spast',
    ]);

    // Names that look official: blocked when the name starts with them
    const RESERVED = Object.freeze(['admin', 'moderator', 'official', 'support', 'quantquiz', 'mathblitz']);

    // Lower case, no underscores, digits read as the letters they imitate (n1gg → nigg)
    function normalize(name) {
        const leet = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' };
        return String(name).toLowerCase().replace(/_/g, '').replace(/[013457]/g, d => leet[d]);
    }

    function isBlocked(name) {
        const n = normalize(name);
        return BLOCKED.some(w => n.includes(w)) || RESERVED.some(w => n.startsWith(w));
    }

    // 'ok' | 'format' | 'blocked'
    function check(name) {
        if (!FORMAT.test(name)) return 'format';
        return isBlocked(name) ? 'blocked' : 'ok';
    }

    return { FORMAT, BLOCKED, RESERVED, normalize, isBlocked, check };
})();
