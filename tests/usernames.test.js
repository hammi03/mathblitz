// WP3.5 username rules: js/usernames.js (form message) and the SQL filter (the decision)
// must agree. Unit tests, list parity, and the same verdict for sample names in both.
const test   = require('node:test');
const assert = require('node:assert/strict');
const fs     = require('node:fs');
const path   = require('node:path');
const { loadModule } = require('./helpers');
const { freshDb, MIGRATIONS_DIR } = require('./sql-helpers');

const Usernames = loadModule('usernames.js', 'Usernames');
const plain = x => JSON.parse(JSON.stringify(x));

const SAMPLES = {
    ok: ['mathwizard42', 'Anna_99', 'grapefruit', 'therapist', 'peacock', 'Stafford', 'classic_fan', 'Hancock',
         'assassin', 'cockpit', 'NaziraKhan', 'Nazir_Ahmed', 'Swanky', 'Atwater'],
    // Accepted false positives (D-020): rare in practice, the stem is too clear to drop
    acceptedFalsePositives: ['Scunthorpe', 'Yoshitaka', 'Penistone', 'officially_me', 'supporter_of_x'],
    blocked: ['fuck_you', 'FUCKER', 'f_u_c_k', 'sh1thead', 'b1tch', 'n1gg4', 'Hitler88', 'sieg_heil', 'Arschloch',
              'admin', 'Admin_Team', 'Moderator1', 'QuantQuizOfficial', 'support', 'official_qq', 'Wichser_3', 'p0rnstar'],
};

test('U-01 format: 3-20 letters, digits or _', () => {
    assert.equal(Usernames.check('ab'), 'format');
    assert.equal(Usernames.check('a'.repeat(21)), 'format');
    assert.equal(Usernames.check('has space'), 'format');
    assert.equal(Usernames.check('<b>x</b>'), 'format');
    assert.equal(Usernames.check('abc'), 'ok');
});

test('U-02 offensive and official-looking names are blocked, ordinary ones are not', () => {
    for (const n of SAMPLES.blocked) assert.equal(Usernames.check(n), 'blocked', n);
    for (const n of SAMPLES.ok)      assert.equal(Usernames.check(n), 'ok', n);
    for (const n of SAMPLES.acceptedFalsePositives) assert.equal(Usernames.check(n), 'blocked', n);
});

test('U-03 the client lists are the lists in the SQL migration', () => {
    const file = fs.readdirSync(MIGRATIONS_DIR).find(f => f.endsWith('_username_filter.sql'));
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    const arrays = [...sql.matchAll(/unnest\(array\[([\s\S]*?)\]\)/g)].map(m => [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]));
    assert.equal(arrays.length, 2);
    assert.deepEqual(arrays[0], plain(Usernames.BLOCKED));
    assert.deepEqual(arrays[1], plain(Usernames.RESERVED));
    assert.match(sql, /translate\(replace\(lower\(p_username\), '_', ''\), '013457', 'oieast'\)/, 'same digit mapping as normalize()');
});

test('U-04 client and database give the same verdict for every sample name', async () => {
    const d = await freshDb();
    try {
        for (const n of [...SAMPLES.ok, ...SAMPLES.blocked, ...SAMPLES.acceptedFalsePositives]) {
            const [{ b }] = await d.admin('select _username_blocked($1) as b', [n]);
            assert.equal(b, Usernames.isBlocked(n), n);
        }
    } finally { await d.close(); }
});
