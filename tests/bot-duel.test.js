const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModule } = require('./helpers');

function setup(t) {
    t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_000_000 });
    const BotDuel = loadModule('bot-duel.js', 'BotDuel');
    const events = [];
    return { BotDuel, events, onEvent: (name, data) => events.push({ name, data }) };
}
const names = ev => ev.map(e => e.name);

function running(t) {
    const s = setup(t);
    s.BotDuel.start('medium', s.onEvent);
    // The search length is random, so step until the duel has actually begun
    for (let i = 0; i < 100 && !s.events.some(e => e.name === 'duel_start'); i++) t.mock.timers.tick(100);
    return s;
}

test('event order: searching, matched, countdown 3-2-1-0, duel_start', (t) => {
    const { BotDuel, events, onEvent } = setup(t);
    BotDuel.start('medium', onEvent);
    assert.deepEqual(names(events), ['searching']);
    t.mock.timers.tick(1_800);
    assert.equal(events[1].name, 'matched');
    assert.equal(events[1].data.opponentIsBot, true);
    t.mock.timers.tick(4_000);
    assert.deepEqual(events.filter(e => e.name === 'countdown').map(e => e.data), [3, 2, 1, 0]);
    assert.ok(names(events).includes('duel_start'));
    BotDuel.stop();
});

test('search phase lasts 1.2 to 1.8 s', (t) => {
    const { BotDuel, events, onEvent } = setup(t);
    BotDuel.start('easy', onEvent);
    t.mock.timers.tick(1_199);
    assert.equal(names(events).includes('matched'), false);
    t.mock.timers.tick(602);
    assert.equal(names(events).includes('matched'), true);
    BotDuel.stop();
});

test('the clock shows one tick per second from 59 down to 0, then the duel ends once', (t) => {
    const { BotDuel, events } = running(t);
    // Step in 100 ms: a single big tick would move Date.now() to the end before any interval ran
    for (let i = 0; i < 605; i++) t.mock.timers.tick(100);
    const ticks = events.filter(e => e.name === 'timer_tick').map(e => e.data.timeLeft);
    assert.equal(ticks[0], 59);
    assert.equal(ticks.at(-1), 0);
    assert.equal(new Set(ticks).size, ticks.length, 'no second reported twice');
    assert.equal(events.filter(e => e.name === 'duel_end').length, 1);
    BotDuel.stop();
});

test('own score: 10 x (floor(streak/3)+1); a wrong answer scores 0 and resets the streak', (t) => {
    const { BotDuel, events } = running(t);
    let q = events.find(e => e.name === 'matched').data.firstQuestion;
    const scores = [];
    for (let i = 0; i < 4; i++) {
        BotDuel.submitAnswer(q.answer);
        t.mock.timers.tick(1);
        const r = events.filter(e => e.name === 'answer_result').at(-1).data;
        scores.push(r.pointsEarned);
        q = r.nextQuestion;
    }
    assert.deepEqual(scores, [10, 10, 20, 20]);
    BotDuel.submitAnswer(q.answer + 1);
    t.mock.timers.tick(1);
    const wrong = events.filter(e => e.name === 'answer_result').at(-1).data;
    assert.equal(wrong.correct, false);
    assert.equal(wrong.pointsEarned, 0);
    assert.equal(wrong.score, 60);
    BotDuel.stop();
});

test('pause freezes clock and bot; resume continues with the time that was left', (t) => {
    const { BotDuel, events } = running(t);
    t.mock.timers.tick(10_000);
    const before = events.length;
    BotDuel.pause();
    t.mock.timers.tick(30_000);
    assert.equal(events.length, before, 'nothing happens while paused');
    BotDuel.resume();
    t.mock.timers.tick(49_500);
    assert.equal(events.some(e => e.name === 'duel_end'), false, 'about 0.5 s left');
    t.mock.timers.tick(1_000);
    assert.equal(events.filter(e => e.name === 'duel_end').length, 1);
    BotDuel.stop();
});

test('forfeit ends the duel at once as a loss, nothing runs afterwards', (t) => {
    const { BotDuel, events } = running(t);
    BotDuel.forfeit();
    const end = events.find(e => e.name === 'duel_end').data;
    assert.equal(end.winner, 1);
    assert.equal(end.reason, 'forfeit');
    const n = events.length;
    t.mock.timers.tick(70_000);
    assert.equal(events.length, n);
});

test('stop() silences everything, also while searching', (t) => {
    const { BotDuel, events, onEvent } = setup(t);
    BotDuel.start('hard', onEvent);
    BotDuel.stop();
    t.mock.timers.tick(10_000);
    assert.deepEqual(names(events), ['searching']);
});
