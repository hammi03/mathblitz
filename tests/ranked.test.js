// Ranked (server-scored) rounds: the server measures time from start to submit, so the
// client clock must not stop either (B-02, owner decision E12). Practice rounds still pause.
const test   = require('node:test');
const assert = require('node:assert/strict');
const { loadModule } = require('./helpers');

const Game = loadModule('game.js', 'Game');
const list = n => Array.from({ length: n }, () => ({ display: '12 × 13', answer: 156 }));

test('B-02 ranked classic: pause() does not stop the clock, the round ends on time', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
    Game.start({ mode: 'classic', difficulty: 'easy', timeLimit: 60, predefinedQuestions: list(150), ranked: true });
    t.mock.timers.tick(10_000);
    Game.pause();
    assert.equal(Game.isPaused(), false);
    t.mock.timers.tick(30_000);                      // the leave dialog is open for 30 s
    Game.resume();
    assert.equal(Game.tick().timeLeft, 20);          // the 30 s were not given back
    t.mock.timers.tick(20_000);
    assert.equal(Game.tick().gameOver, true);
});

test('B-02 ranked sprint and daily: elapsed time includes time spent in the leave dialog', (t) => {
    for (const mode of ['sprint', 'daily']) {
        t.mock.timers.reset();
        t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
        Game.start({ mode, difficulty: 'medium', predefinedQuestions: list(mode === 'daily' ? 20 : 10), ranked: true });
        Game.pause();
        t.mock.timers.tick(12_000);
        Game.resume();
        assert.equal(Game.elapsedSeconds(), '12.00', mode);
        assert.notEqual(Game.submitAnswer(156), null, `${mode}: answers are taken, the round was never paused`);
    }
});

test('practice rounds (not ranked) keep the pausable clock', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
    Game.start({ mode: 'classic', difficulty: 'easy', timeLimit: 60 });
    Game.pause();
    assert.equal(Game.isPaused(), true);
    t.mock.timers.tick(30_000);
    Game.resume();
    assert.equal(Game.tick().timeLeft, 60);
    assert.equal(Game.snapshot().ranked, false);
});

test('B-23 ranked classic: past the 150 server problems the round goes on with local ones, which submit_game rejects', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
    Game.start({ mode: 'classic', difficulty: 'easy', timeLimit: 90, predefinedQuestions: list(150), ranked: true });
    for (let i = 0; i < 150; i++) assert.equal(Game.submitAnswer(1).gameOver, false);   // wrong answers count too
    assert.equal(Game.snapshot().answers.length, 150);
    assert.notEqual(Game.getCurrentQuestion(), undefined, 'a local problem follows');
    Game.submitAnswer(1);
    assert.equal(Game.snapshot().answers.length, 151);   // > 150 → submit_game: too_many_answers
});
