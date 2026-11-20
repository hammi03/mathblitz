const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModule } = require('./helpers');

const Game = loadModule('game.js', 'Game');
const q = (a, b) => ({ display: `${a} × ${b}`, answer: a * b });

test('scoring: 10 base points, multiplier grows every 3rd streak step', () => {
    Game.start({ mode: 'zen', difficulty: 'easy' });
    const earned = [];
    for (let i = 0; i < 7; i++) earned.push(Game.submitAnswer(Game.getCurrentQuestion().answer).pointsEarned);
    // streak 1..7 -> multiplier floor(s/3)+1 -> 1,1,2,2,2,3,3
    assert.deepEqual(earned, [10, 10, 20, 20, 20, 30, 30]);
});

test('a wrong answer resets the streak and scores nothing', () => {
    Game.start({ mode: 'zen', difficulty: 'easy' });
    Game.submitAnswer(Game.getCurrentQuestion().answer);
    const r = Game.submitAnswer(Game.getCurrentQuestion().answer + 1);
    assert.equal(r.correct, false);
    assert.equal(r.pointsEarned, 0);
    assert.equal(r.state.streak, 0);
    assert.equal(r.state.bestStreak, 1);
    assert.equal(r.state.wrong, 1);
});

test('level goes up every 5 correct answers', () => {
    Game.start({ mode: 'zen', difficulty: 'easy' });
    let levelUps = 0;
    for (let i = 0; i < 10; i++) if (Game.submitAnswer(Game.getCurrentQuestion().answer).leveledUp) levelUps++;
    assert.equal(levelUps, 2);
    assert.equal(Game.snapshot().level, 3);
});

test('sprint ends after exactly 10 questions', () => {
    Game.start({ mode: 'sprint', difficulty: 'medium' });
    let r;
    for (let i = 0; i < 10; i++) {
        assert.equal(Game.isRunning(), true);
        r = Game.submitAnswer(Game.getCurrentQuestion().answer);
    }
    assert.equal(r.gameOver, true);
    assert.equal(Game.isRunning(), false);
    assert.equal(Game.submitAnswer(1), null);
});

test('daily and community end after their question list and use it in order', () => {
    const list = [q(12, 13), q(14, 15), q(16, 17)];
    Game.start({ mode: 'daily', predefinedQuestions: list });
    assert.equal(Game.getCurrentQuestion().answer, 156);
    Game.submitAnswer(156);
    assert.equal(Game.getCurrentQuestion().answer, 210);
    Game.submitAnswer(210);
    assert.equal(Game.submitAnswer(272).gameOver, true);
});

test('generated questions stay in the difficulty range and avoid trivial multiples', () => {
    const ranges = { easy: [11, 49, 10], medium: [51, 99, 10], hard: [101, 3000, 100] };
    for (const [diff, [min, max, noMult]] of Object.entries(ranges)) {
        for (let i = 0; i < 200; i++) {
            Game.start({ mode: 'zen', difficulty: diff });
            const cur = Game.getCurrentQuestion();
            const [a, b] = cur.display.split(' × ').map(Number);
            assert.equal(cur.answer, a * b);
            for (const n of [a, b]) {
                assert.ok(n >= min && n <= max, `${diff}: ${n} out of range`);
                assert.notEqual(n % noMult, 0, `${diff}: ${n} is a multiple of ${noMult}`);
            }
        }
    }
});

test('classic: pause stops the clock, resume gives the paused time back', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
    Game.start({ mode: 'classic', difficulty: 'easy', timeLimit: 60 });
    t.mock.timers.tick(10_000);
    assert.equal(Game.tick().timeLeft, 50);
    Game.pause();
    t.mock.timers.tick(30_000);
    assert.equal(Game.submitAnswer(1), null, 'no answers while paused');
    Game.resume();
    assert.equal(Game.tick().timeLeft, 50);
    t.mock.timers.tick(50_000);
    assert.equal(Game.tick().gameOver, true);
});
