/**
 * ui.js — All DOM reads/writes live here.
 * Nothing here knows about game rules.
 */

// Escape any user- or server-provided text before putting it into innerHTML
function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
}

const UI = (() => {

    const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    // ── Seven-segment windows ─────────────────────────────────────────────────
    // Every .led shows its unlit segments behind the lit ones: the same text with each
    // digit (and minus) as an 8, so both layers line up cell for cell. CSS draws it from
    // data-ghost; screen readers skip it (empty alt text on the pseudo-element).
    function ghostOf(text) { return text.replace(/[0-9-]/g, '8'); }
    function syncGhost(el) {
        const ghost = ghostOf(el.textContent);
        if (el.dataset.ghost !== ghost) el.dataset.ghost = ghost;
    }
    document.querySelectorAll('.led').forEach(syncGhost);
    new MutationObserver(records => {
        const touched = new Set();
        for (const rec of records) {
            const node = rec.target.nodeType === 1 ? rec.target : rec.target.parentElement;
            const led  = node?.closest?.('.led');
            if (led) touched.add(led);
            rec.addedNodes.forEach(n => {
                if (n.nodeType !== 1) return;
                if (n.matches('.led')) touched.add(n);
                n.querySelectorAll('.led').forEach(l => touched.add(l));
            });
        }
        touched.forEach(syncGhost);
    }).observe(document.body, { subtree: true, childList: true, characterData: true });

    // A problem "a × b": two windows with the operator plate between them. The text
    // stays "a × b" for tests, the miss line and screen readers.
    // A drawn check or cross. The glyph stays in the text (screen readers, copy, tests);
    // the CSS draws the mark over it, in the stroke of the other marks (no type glyphs as icons).
    function mark(ok) {
        return `<span class="mark ${ok ? 'mark-ok' : 'mark-no'}">${ok ? '✓' : '✗'}</span>`;
    }

    // Verdict line: "✓ Correct +20" or "✗ Wrong, it's N (a × b)", with a drawn mark
    function setVerdict(el, ok, text) {
        el.innerHTML = mark(ok) + escapeHtml(text.replace(/^[✓✗]/, ''));
        el.className = `feedback ${ok ? 'correct' : 'wrong'}`;
    }

    function renderProblem(el, display) {
        const m = /^(\d+) × (\d+)$/.exec(display);
        if (!m) { el.textContent = display; delete el.dataset.digits; return; }
        el.dataset.digits = String(m[1].length + m[2].length);   // the CSS sizes the digits to fit
        el.innerHTML = `<span class="led">${m[1]}</span><span class="op"> × </span><span class="led">${m[2]}</span>`;
    }

    // Restart a CSS animation class on an element
    function replay(el, cls) {
        if (!el) return;
        el.classList.remove(cls);
        void el.offsetWidth;
        el.classList.add(cls);
    }

    const screens = {
        menu:        document.getElementById('screen-menu'),
        game:        document.getElementById('screen-game'),
        results:     document.getElementById('screen-results'),
        leaderboard: document.getElementById('screen-leaderboard'),
        duel:        document.getElementById('screen-duel'),
        history:     document.getElementById('screen-history'),
    };

    // ── Screens ───────────────────────────────────────────────────────────────

    // Only the active screen is in the page; the others are hidden and inert.
    // Focus moves to the new screen's heading (not on the first render).
    let firstRender = true;

    function showScreen(name) {
        Object.entries(screens).forEach(([key, s]) => {
            const on = key === name;
            s.classList.toggle('active', on);
            s.hidden = !on;
            s.inert  = !on;
        });
        window.scrollTo(0, 0);
        if (!firstRender) focusHeading(screens[name]);
        firstRender = false;
        document.dispatchEvent(new CustomEvent('screenchange', { detail: name }));
    }

    // The visible h1 of a screen (duel phases hide theirs)
    function focusHeading(root) {
        const h1 = [...root.querySelectorAll('h1')].find(h => h.getClientRects().length > 0);
        h1?.focus({ preventScroll: true });
    }

    // ── Choice buttons: the .active look is mirrored into aria-pressed ────────

    function initPressedState() {
        const choices = document.querySelectorAll('.mode-btn, .pill-btn, .modal-tab');
        const sync = b => b.setAttribute('aria-pressed', String(b.classList.contains('active')));
        choices.forEach(b => {
            sync(b);
            new MutationObserver(() => sync(b)).observe(b, { attributes: true, attributeFilter: ['class'] });
        });
    }

    // ── Dialogs: focus in, Escape out, page behind them inert ─────────────────

    function initDialogs() {
        const behind   = document.querySelectorAll('#main, .legal-footer');
        const overlays = [...document.querySelectorAll('.modal-overlay')];
        const closers  = { 'auth-modal': 'auth-close', 'profile-modal': 'profile-close-btn', 'submit-modal': 'submit-close-btn' };
        let returnTo   = null;

        const sync = () => {
            const open = overlays.find(o => o.classList.contains('active'));
            behind.forEach(el => { el.inert = !!open; });
            if (open && !open.contains(document.activeElement)) {
                returnTo = document.activeElement;
                open.querySelector('input, button:not([disabled])')?.focus();
            } else if (!open && returnTo) {
                returnTo.focus?.({ preventScroll: true });
                returnTo = null;
            }
        };
        overlays.forEach(o => new MutationObserver(sync).observe(o, { attributes: true, attributeFilter: ['class'] }));

        document.addEventListener('keydown', e => {
            const open = overlays.find(o => o.classList.contains('active'));
            if (!open) return;
            if (e.key === 'Escape') {
                e.preventDefault();
                if (open.id === 'app-dialog') closeDialog('dismiss');
                else document.getElementById(closers[open.id])?.click();
            } else if (e.key === 'Tab') {
                // Focus trap: Tab and Shift+Tab cycle inside the open dialog
                const items = [...open.querySelectorAll('button, input, textarea, a[href], [tabindex]:not([tabindex="-1"])')]
                    .filter(el => !el.disabled && el.getClientRects().length);
                if (!items.length) return;
                const first = items[0], last = items[items.length - 1];
                if (e.shiftKey && (document.activeElement === first || !open.contains(document.activeElement))) {
                    e.preventDefault(); last.focus();
                } else if (!e.shiftKey && (document.activeElement === last || !open.contains(document.activeElement))) {
                    e.preventDefault(); first.focus();
                }
            }
        });
    }

    // ── In-app dialog (instead of confirm / prompt) ───────────────────────────
    // dialog({ title, body, primary, secondary, onOpen, onPrimary }) → Promise of
    // 'primary' | 'secondary' | 'dismiss' (Escape). body is trusted HTML. danger: the
    // secondary action destroys something (give up, delete) and is drawn in red.
    // The primary action is the big yellow button, the secondary a quiet text
    // button. Focus goes to the primary button and returns to the opener.
    // onPrimary runs inside the tap (needed for clipboard access on iOS);
    // returning false keeps the dialog open.

    let dialogResolve = null;
    let dialogOpener  = null;
    let dialogOnPrimary = null;

    function dialog({ title, body = '', primary, secondary, danger = false, onOpen, onPrimary }) {
        if (dialogResolve) closeDialog('dismiss');
        const overlay = document.getElementById('app-dialog');
        document.getElementById('app-dialog-title').textContent = title;
        document.getElementById('app-dialog-body').innerHTML   = body;
        const p = document.getElementById('app-dialog-primary');
        const s = document.getElementById('app-dialog-secondary');
        p.textContent = primary;
        p.disabled    = false;
        s.textContent = secondary ?? '';
        s.classList.toggle('hidden', !secondary);
        s.classList.toggle('danger', danger);
        return new Promise(resolve => {
            dialogResolve = resolve;
            dialogOpener  = document.activeElement;
            dialogOnPrimary = onPrimary ?? null;
            overlay.classList.add('active');      // initDialogs makes the page behind inert
            p.focus();
            onOpen?.(overlay);
        });
    }

    function closeDialog(result) {
        const resolve = dialogResolve;
        const opener  = dialogOpener;
        const overlay = document.getElementById('app-dialog');
        dialogResolve = dialogOpener = dialogOnPrimary = null;
        overlay.classList.remove('active');
        resolve?.(result);
        // Back to the opener, unless the caller already moved focus (e.g. to the answer field)
        setTimeout(() => {
            const a = document.activeElement;
            if (!a || a === document.body || overlay.contains(a)) opener?.focus?.({ preventScroll: true });
        }, 0);
    }

    function isDialogOpen() { return !!dialogResolve; }

    function initAppDialog() {
        document.getElementById('app-dialog-primary').addEventListener('click', () => {
            if (dialogOnPrimary && dialogOnPrimary() === false) return;
            closeDialog('primary');
        });
        document.getElementById('app-dialog-secondary').addEventListener('click', () => closeDialog('secondary'));
        // Enter in a dialog field triggers the main action, like a form
        document.getElementById('app-dialog').addEventListener('keydown', e => {
            if (e.key === 'Enter' && e.target.matches('input')) {
                e.preventDefault();
                document.getElementById('app-dialog-primary').click();
            }
        });
    }

    // ── Toast (instead of alert): polite, gone after ~4 s, no tap needed ──────

    let toastTimer = null;

    function toast(text) {
        const el = document.getElementById('toast');
        clearTimeout(toastTimer);
        el.classList.remove('show');
        el.textContent = '';
        // New text after a beat so screen readers announce a repeat as well
        setTimeout(() => { el.textContent = text; el.classList.add('show'); }, 50);
        toastTimer = setTimeout(() => el.classList.remove('show'), 4050);
    }

    // ── Game HUD ──────────────────────────────────────────────────────────────

    function updateHUD(state) {
        document.getElementById('score-display').textContent  = state.score;
        const streakEl = document.getElementById('streak-display');
        streakEl.textContent = state.streak;
        // 🔥 from 3 in a row, hotter at 6 and 9 (same steps as the score multiplier)
        streakEl.dataset.heat = String(Math.min(Math.floor(state.streak / 3), 3));
        document.getElementById('level-display').textContent  = state.level;
    }

    function updateTimer(timeLeft) {
        document.getElementById('timer-label').textContent = 'Time';   // may still say "Done" after a sprint
        const el = document.getElementById('timer-display');
        el.textContent = timeLeft;
        // The last ten seconds run in red segments
        el.style.color = timeLeft <= 10 ? 'var(--led-red)' : '';
        // Final seconds: the clock beats once per second
        if (timeLeft > 0 && timeLeft <= 5) replay(el, 'beat');
        else el.classList.remove('beat');
    }

    function updateSprintProgress(answered, total) {
        document.getElementById('timer-label').textContent   = 'Done';
        document.getElementById('timer-display').textContent = `${answered}/${total}`;
        document.getElementById('timer-display').style.color = '';
    }

    function updateZenTimer(elapsed) {
        document.getElementById('timer-label').textContent   = 'Time';
        document.getElementById('timer-display').textContent = elapsed + 's';
        document.getElementById('timer-display').style.color = '';
    }

    // ── Question ──────────────────────────────────────────────────────────────

    // While a round waits for its problems from the server
    function showLoading() {
        showCombo(0);
        document.getElementById('question-card').setAttribute('aria-busy', 'true');
        document.getElementById('question-display').textContent = '…';
        const fb = document.getElementById('feedback');
        fb.textContent = 'Loading problems…';
        fb.className   = 'feedback';
    }

    function showQuestion(question) {
        document.getElementById('question-card').setAttribute('aria-busy', 'false');
        renderProblem(document.getElementById('question-display'), question.display);
        const input = document.getElementById('answer-input');
        input.value = '';
        input.className = '';
        input.focus();
        // The feedback line stays: after a miss it still shows the right answer while the
        // next question is up; it clears as soon as the next answer is typed (AK-02.2)
    }

    // ── Feedback ──────────────────────────────────────────────────────────────

    // Correct: a glow ring on the card; wrong: it shakes
    function flashCard(card, correct) {
        replay(card, correct ? 'hit' : 'miss');
    }

    // Combo tab on the card: the current multiplier and three pips that fill up to the
    // next one (Questions.STREAK_BONUS_EVERY in a row). Hidden until the first hit.
    function showCombo(streak) {
        const el    = document.getElementById('combo');
        const every = Questions.STREAK_BONUS_EVERY;
        if (!el.firstChild) {
            el.innerHTML = '<span class="combo-mult"></span><span class="combo-pips">' + '<i></i>'.repeat(every) + '</span>';
        }
        if (streak < 1) { el.classList.remove('on', 'hot'); return; }
        const mult   = Questions.multiplier(streak);
        const label  = el.querySelector('.combo-mult');
        const text   = `×${mult}`;
        if (label.textContent !== text) {
            const stepUp = label.textContent !== '' && mult > 1;
            label.textContent = text;
            if (stepUp) replay(el, 'pop');
        }
        el.querySelectorAll('.combo-pips i').forEach((pip, i) => pip.classList.toggle('on', i < streak % every));
        el.classList.toggle('hot', mult > 1);
        el.classList.add('on');
    }

    // `problem` is the display text of the problem just answered: the verdict stays on screen
    // under the next problem, so it names the one it is about
    function showFeedback(correct, pointsEarned, multiplier, correctAnswer, streak = 0, problem = '') {
        const fb    = document.getElementById('feedback');
        const input = document.getElementById('answer-input');
        flashCard(document.getElementById('question-card'), correct);
        showCombo(correct ? streak : 0);

        if (correct) {
            const bonus = multiplier > 1 ? ` ×${multiplier}` : '';
            setVerdict(fb, true, ` Correct +${pointsEarned}${bonus}`);
            input.classList.add('correct');
            spawnScorePop(pointsEarned, multiplier);
        } else {
            document.querySelectorAll('.score-pop').forEach(pop => pop.remove());   // no "+20" next to a miss
            setVerdict(fb, false, missText(correctAnswer, problem));
            input.classList.add('wrong');
        }
    }

    function missText(correctAnswer, problem) {
        return `✗ Wrong, it's ${correctAnswer}${problem ? ` (${problem})` : ''}`;
    }

    function clearFeedback() {
        const fb = document.getElementById('feedback');
        fb.textContent = '\u00A0';
        fb.className   = 'feedback';
    }

    // ── Floating score pop ────────────────────────────────────────────────────
    // At most MAX_POPS at once (the oldest goes first); none with reduced motion, where
    // the feedback line already says "+N".

    const MAX_POPS = 3;

    function spawnScorePop(points, multiplier) {
        if (reduceMotion()) return;
        const live = document.querySelectorAll('.score-pop');
        for (let i = 0; i <= live.length - MAX_POPS; i++) live[i].remove();
        const el       = document.createElement('div');
        el.className   = 'score-pop';
        el.textContent = multiplier > 1 ? `+${points} ×${multiplier}` : `+${points}`;

        // A small readout at the left end of the answer window, which is empty again once the
        // answer is in (the digits sit on the right)
        const well = document.querySelector('#screen-game .answer-well').getBoundingClientRect();
        el.style.left = `${well.left + 8}px`;
        el.style.top  = `${well.top + well.height / 2}px`;

        document.body.appendChild(el);
        el.addEventListener('animationend', () => el.remove());
        setTimeout(() => el.remove(), 1200);   // in case the animation never runs
    }

    // ── Level-up flash ────────────────────────────────────────────────────────

    function flashLevelUp(level) {
        const el = document.getElementById('level-display');
        el.classList.add('lit');   // the level on the score plate lights up for a moment
        setTimeout(() => el.classList.remove('lit'), 600);
    }

    // ── Results ───────────────────────────────────────────────────────────────

    // Headline for the result: frames it against the personal best (peak-end)
    function verdict(state, elapsed, { isNewBest, prevBest }) {
        const sprint = state.mode === 'sprint';
        const value  = sprint ? parseFloat(elapsed) : state.score;
        if (state.mode === 'daily') return { title: 'Daily done', delta: '' };
        if (isNewBest && prevBest !== null && state.score > 0) {
            const delta = sprint ? `${(prevBest - value).toFixed(1)}s faster than your old best`
                                 : `+${value - prevBest} on your old best`;
            return { title: 'New best!', delta };
        }
        if (prevBest === null || state.mode === 'zen' || state.mode === 'community') {
            return { title: prevBest === null && state.score > 0 ? 'First score set' : 'Round over', delta: '' };
        }
        const gap   = sprint ? value - prevBest : prevBest - value;
        const close = sprint ? gap <= prevBest * 0.15 : gap <= Math.max(10, prevBest * 0.15);
        const shown = sprint ? `${gap.toFixed(1)}s` : String(gap);
        return close
            ? { title: 'So close', delta: `${shown} short of your best (${sprint ? prevBest + 's' : prevBest})` }
            : { title: 'Round over', delta: `Your best: ${sprint ? prevBest + 's' : prevBest}` };
    }

    function showResults(state, elapsed, best) {
        const total    = state.correct + state.wrong;
        const accuracy = total > 0 ? Math.round((state.correct / total) * 100) : 0;
        const sprint   = state.mode === 'sprint';

        document.getElementById('results-sub').textContent =
            state.mode === 'classic'   ? `Classic, ${state.totalTime} seconds, ${state.difficulty}` :
            sprint                     ? `Sprint, 10 questions, ${state.difficulty}` :
            state.mode === 'daily'     ? (state.practiceSet ? 'Practice daily' : 'Daily challenge') :
            state.mode === 'community' ? 'Community problems' : 'Zen session';

        const v = verdict(state, elapsed, best);
        const screen = screens.results;
        document.getElementById('results-title').textContent = v.title;
        document.getElementById('res-delta').textContent     = v.delta;
        const heroLabel = document.getElementById('res-hero-label');
        heroLabel.textContent = sprint ? 'seconds' : 'points';
        heroLabel.classList.toggle('sr-only', sprint);   // the sprint time already carries its "s"
        document.getElementById('res-missed').textContent = state.wrong;
        document.getElementById('res-missed-row').classList.toggle('hidden', state.wrong === 0);
        screen.classList.toggle('is-best',  !!best.celebrate);
        screen.classList.toggle('is-close', v.title === 'So close');

        document.getElementById('res-time').textContent = elapsed + 's';
        showScreen('results');

        if (sprint) document.getElementById('res-hero').textContent = elapsed + 's';
        else        countUp('res-hero', state.score, '', 900);
        countUp('res-correct',  state.correct, `/${total}`);
        countUp('res-accuracy', accuracy, '%');
        countUp('res-streak',   state.bestStreak);

        if (best.celebrate) setTimeout(confetti, 350);

        // One spoken summary instead of the count-up animation
        const ending = state.mode === 'classic' ? "Time's up. " : '';
        const value  = sprint ? `${elapsed} seconds` : `${state.score} points`;
        announce(`${ending}${v.title}. ${value}. ${v.delta}`.trim());
    }

    // Polite screen-reader message (cleared first so a repeat is read again)
    function announce(text) {
        const el = document.getElementById('announcer');
        el.textContent = '';
        setTimeout(() => { el.textContent = text; }, 60);
    }

    // ── Confetti: segment shards in the LED colours burst from the score ──────

    function confetti() {
        if (reduceMotion()) return;
        const origin = document.getElementById('res-hero').getBoundingClientRect();
        const colors = ['var(--led)', 'var(--led-dim)', 'var(--led-red)', 'var(--text)'];   // the sign's own segment colours
        const layer  = document.createElement('div');
        layer.className = 'confetti';
        for (let i = 0; i < 46; i++) {
            const bit   = document.createElement('i');
            const angle = Math.random() * Math.PI * 2;
            const dist  = 90 + Math.random() * 170;
            bit.style.left = `${origin.left + origin.width / 2}px`;
            bit.style.top  = `${origin.top + origin.height / 2}px`;
            bit.style.background = colors[i % colors.length];
            bit.style.setProperty('--dx',  `${Math.cos(angle) * dist}px`);
            bit.style.setProperty('--dy',  `${Math.sin(angle) * dist - 60}px`);
            bit.style.setProperty('--rot', `${Math.random() * 720 - 360}deg`);
            bit.style.animationDelay = `${Math.random() * 0.08}s`;
            layer.appendChild(bit);
        }
        document.body.appendChild(layer);
        setTimeout(() => layer.remove(), 1600);
    }

    // Results tick up from 0 like a scoreboard (instant with reduced motion)
    function countUp(id, target, suffix = '', duration = 700) {
        const el = document.getElementById(id);
        if (reduceMotion() || target <= 0) { el.textContent = target + suffix; return; }
        const start = performance.now();
        function frame(now) {
            const t = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - t, 3);
            el.textContent = Math.round(target * eased) + suffix;
            if (t < 1) requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
    }

    // Lives inside the Play button; hidden until there is a best to show
    function updateBestDisplay(value) {
        document.getElementById('best-display').textContent = value;
        document.getElementById('play-best').classList.toggle('hidden', value === '—');
    }

    // ── Rank-up overlay ───────────────────────────────────────────────────────

    function showRankUp(oldRank, newRank) {
        const overlay = document.getElementById('rankup-overlay');
        document.getElementById('rankup-icon').textContent = newRank.icon;
        // One heading plate that says what happened (no label above it)
        document.getElementById('rankup-name').textContent = `Ranked up: ${newRank.name}`;
        announce(`Ranked up: ${newRank.name}`);
        overlay.classList.add('active');
        Sound.rankUp();
        setTimeout(() => overlay.classList.remove('active'), 2800);
    }

    // ── Number pad (touch screens) ────────────────────────────────────────────
    // Fills every .numpad with keys that type into its answer field and press its
    // Enter button. On touch screens the system keyboard is suppressed
    // (inputmode="none"); a physical keyboard still types into the field.

    const coarse = () => window.matchMedia?.('(pointer: coarse)').matches;

    function mountNumpads() {
        document.querySelectorAll('.numpad').forEach(pad => {
            const input  = document.getElementById(pad.dataset.input);
            const submit = document.getElementById(pad.dataset.submit);
            if (coarse()) input.setAttribute('inputmode', 'none');

            const keys = [
                ['1'], ['2'], ['3'], ['4'], ['5'], ['6'], ['7'], ['8'], ['9'],
                ['Clear', 'clear', 'Clear'], ['0'], ['Delete', 'del', 'Delete'],   // no minus: every answer is positive (B-27)
            ];
            pad.innerHTML = keys.map(([label, key = label, aria]) =>
                `<button type="button" class="key" data-key="${key}"${aria ? ` aria-label="${aria}"` : ''}>${label}</button>`
            ).join('') + '<button type="button" class="key key-enter" data-key="enter">Enter</button>';

            // Keep the focus (and caret) in the answer field
            pad.addEventListener('pointerdown', e => { if (e.target.closest('.key')) e.preventDefault(); });
            pad.addEventListener('click', e => {
                const key = e.target.closest('.key')?.dataset.key;
                if (!key) return;
                if (key === 'enter') { submit.click(); return; }
                let v = input.value;
                if      (key === 'del')   v = v.slice(0, -1);
                else if (key === 'clear') v = '';
                else if (v.replace('-', '').length < 9) v += key;
                input.value = v;
                input.dispatchEvent(new Event('input', { bubbles: true }));
            });

            // Typed or pasted text: digits and one leading minus only (js/questions.js)
            input.addEventListener('input', () => {
                const clean = Questions.sanitizeInput(input.value);
                if (clean !== input.value) input.value = clean;
            });
        });
    }

    // ── History screen ────────────────────────────────────────────────────────

    const MODE_LABEL = { classic: 'Classic', sprint: 'Sprint', zen: 'Zen', daily: 'Daily', community: 'Community' };
    const DIFF_LABEL = { easy: 'easy', medium: 'medium', hard: 'hard' };

    function renderHistory(entries) {
        const list = document.getElementById('history-list');
        if (!entries.length) {
            list.innerHTML = '<p class="lb-empty">No games yet.</p>';
            return;
        }
        list.innerHTML = entries.map((e, i) => {
            const date    = new Date(e.ts).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
            const mode    = MODE_LABEL[e.mode] ?? escapeHtml(e.mode);
            const diff    = DIFF_LABEL[e.diff] ?? '';
            const elapsed = e.mode === 'sprint' ? ` · ${e.elapsed}s` : '';
            const total   = e.correct + e.wrong;
            const acc     = total > 0 ? Math.round((e.correct / total) * 100) : 0;

            const qaHtml = e.questions && e.questions.length
                ? `<div class="history-qa">` +
                  e.questions.map(q =>
                      `<div class="history-qa-item ${q.correct ? 'correct-q' : 'wrong-q'}">
                          <span>${escapeHtml(q.display)}</span>
                          <span>${mark(q.correct)} ${escapeHtml(q.correct ? q.answer : q.given + ' → ' + q.answer)}</span>
                       </div>`
                  ).join('') +
                  `</div>`
                : '';

            const toggleBtn = e.questions && e.questions.length
                ? `<button class="history-toggle" data-idx="${i}" aria-expanded="false">Show problems</button>`
                : '';

            return `
                <div class="history-entry" data-idx="${i}">
                    <div class="history-header">
                        <span class="history-mode">${mode} ${diff}</span>
                        <span class="history-score"><span class="led">${escapeHtml(e.score)}</span> pts</span>
                    </div>
                    <span class="history-meta">${escapeHtml(e.correct)}${mark(true)} ${escapeHtml(e.wrong)}${mark(false)} ${escapeHtml(`· ${acc}% · streak ×${e.streak}${elapsed} · ${date}`)}</span>
                    ${toggleBtn}
                    ${qaHtml}
                </div>`;
        }).join('');

        list.querySelectorAll('.history-toggle').forEach(btn => {
            btn.addEventListener('click', () => {
                const entry = btn.closest('.history-entry');
                const open  = entry.classList.toggle('expanded');
                btn.textContent = open ? 'Hide problems' : 'Show problems';
                btn.setAttribute('aria-expanded', String(open));
            });
        });
    }

    return {
        showScreen,
        focusHeading,
        announce,
        initDialogs,
        initAppDialog,
        dialog,
        closeDialog,
        isDialogOpen,
        toast,
        initPressedState,
        updateHUD,
        updateTimer,
        updateSprintProgress,
        updateZenTimer,
        showLoading,
        showQuestion,
        renderProblem,
        showFeedback,
        missText,
        clearFeedback,
        showResults,
        updateBestDisplay,
        flashLevelUp,
        mark,
        setVerdict,
        flashCard,
        showCombo,
        showRankUp,
        renderHistory,
        mountNumpads,
    };
})();
