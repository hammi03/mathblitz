/**
 * share-card.js — Draws the 1080×1350 result card that is shared as an image.
 * Colours and fonts are read at draw time from the tokens in css/style.css (:root),
 * so the card always matches the app and holds no colour values of its own.
 * Every text is fitted to its box: long values shrink instead of running off the card.
 */
const ShareCard = (() => {

    const W = 1080, H = 1350, PAD = 88;

    // The design tokens, as the stylesheet defines them right now
    function tokens() {
        const css = getComputedStyle(document.documentElement);
        const v = name => css.getPropertyValue('--' + name).trim();
        return {
            bg: v('bg'), surface: v('surface'), text: v('text'), muted: v('muted'),
            plate: v('plate'), ink: v('ink'), inkMuted: v('ink-muted'), inset: v('inset'),
            led: v('led'), ghost: v('led-ghost'), red: v('led-red'),
            num: v('font-num'), plateFont: v('font-plate'),
        };
    }

    let markImg = null;

    function loadMark() {
        if (markImg) return markImg;
        markImg = new Promise(resolve => {
            const img = new Image();
            img.onload  = () => resolve(img);
            img.onerror = () => resolve(null);
            img.src = 'icons/qq-mark.svg';
        });
        return markImg;
    }

    async function fontsReady(t) {
        try {
            await Promise.all([
                document.fonts.load(`700 100px ${t.num}`, '0123456789'),   // DSEG7 has one weight, bold
                document.fonts.load(`800 40px ${t.plateFont}`),
                document.fonts.load(`italic 800 40px ${t.plateFont}`),
                document.fonts.load(`600 40px ${t.plateFont}`),
            ]);
        } catch { /* fall back to system fonts */ }
    }

    function roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }
    function box(ctx, x, y, w, h, r, color) {
        ctx.fillStyle = color;
        roundRect(ctx, x, y, w, h, r);
        ctx.fill();
    }

    // The font size up to `size` at which text fits into maxW
    function fitSize(ctx, text, { weight, size, family, maxW }) {
        let px = size;
        ctx.font = `${weight} ${px}px ${family}`;
        while (px > 12 && ctx.measureText(text).width > maxW) {
            px -= 2;
            ctx.font = `${weight} ${px}px ${family}`;
        }
        return px;
    }

    // Draws text at the largest size up to `size` that fits into maxW
    function fitText(ctx, text, x, y, { weight, size, family, maxW, color }) {
        const px = fitSize(ctx, text, { weight, size, family, maxW });
        ctx.fillStyle = color;
        ctx.fillText(text, x, y);
        return px;
    }

    // A seven-segment readout, right-aligned at x: the unlit segments (every digit an 8)
    // first, the lit digits on top, exactly as the app's windows draw them
    // A check or a cross in strokes, the same marks as in the app
    function drawMark(ctx, ok, x, y, size, colour) {
        const p = (fx, fy) => [x + fx * size, y + fy * size];
        ctx.save();
        ctx.strokeStyle = colour;
        ctx.lineWidth   = size * 0.13;
        ctx.lineCap     = 'round';
        ctx.lineJoin    = 'round';
        ctx.beginPath();
        if (ok) {
            ctx.moveTo(...p(0.24, 0.53)); ctx.lineTo(...p(0.43, 0.72)); ctx.lineTo(...p(0.78, 0.31));
        } else {
            ctx.moveTo(...p(0.3, 0.3)); ctx.lineTo(...p(0.7, 0.7));
            ctx.moveTo(...p(0.7, 0.3)); ctx.lineTo(...p(0.3, 0.7));
        }
        ctx.stroke();
        ctx.restore();
    }

    function ledText(ctx, t, text, x, y, size, maxW, color) {
        const px = fitSize(ctx, text, { weight: 700, size, family: t.num, maxW });
        ctx.font = `700 ${px}px ${t.num}`;
        ctx.textAlign = 'right';
        ctx.fillStyle = t.ghost;
        ctx.fillText(text.replace(/[0-9-]/g, '8'), x, y);
        ctx.fillStyle = color;
        ctx.fillText(text, x, y);
        ctx.textAlign = 'left';
        return px;
    }

    /**
     * data: { title, date, headline, headlineLabel, stats: [[label, value]],
     *         grid: [bool] | null, host }
     */
    async function render(data) {
        const t = tokens();
        await fontsReady(t);
        const mark = await loadMark();

        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');
        const inner = W - PAD * 2;

        ctx.fillStyle = t.bg;
        ctx.fillRect(0, 0, W, H);
        ctx.textBaseline = 'top';

        // Brand plate: the sign's top board
        let y = PAD - 20;
        box(ctx, PAD - 28, y, inner + 56, 136, 14, t.plate);
        if (mark) ctx.drawImage(mark, PAD - 4, y + 18, 100, 100);
        const nameX = PAD + (mark ? 124 : 0);
        fitText(ctx, 'QuantQuiz', nameX, y + 22, { weight: 'italic 800', size: 92, family: t.plateFont, maxW: W - PAD - nameX, color: t.bg });

        // Mode + date, lettered on the enamel
        y += 176;
        fitText(ctx, data.title.toUpperCase(), PAD, y, { weight: 800, size: 54, family: t.plateFont, maxW: inner, color: t.text });
        if (data.date) fitText(ctx, data.date, PAD, y + 62, { weight: 600, size: 42, family: t.plateFont, maxW: inner, color: t.muted });

        // The number people compare, in the big window, its label on a plate
        y += 132;
        box(ctx, PAD - 28, y, inner + 56, 360, 16, t.inset);
        ledText(ctx, t, data.headline, PAD + inner - 8, y + 44, 210, inner - 40, t.led);
        const label = data.headlineLabel.toUpperCase();
        ctx.font = `800 38px ${t.plateFont}`;
        const labelW = Math.min(ctx.measureText(label).width + 36, inner);
        box(ctx, PAD + inner - labelW + 8, y + 282, labelW, 54, 8, t.plate);
        fitText(ctx, label, PAD + inner - labelW + 26, y + 290, { weight: 800, size: 38, family: t.plateFont, maxW: labelW - 36, color: t.ink });

        // Stats: a label plate over a window per value
        y += 400;
        const gap = 18;
        const colW = (inner + 56 - gap * (data.stats.length - 1)) / data.stats.length;
        data.stats.forEach(([label, value], i) => {
            const x = PAD - 28 + i * (colW + gap);
            box(ctx, x, y, colW, 54, 10, t.plate);
            fitText(ctx, label.toUpperCase(), x + 16, y + 10, { weight: 800, size: 32, family: t.plateFont, maxW: colW - 32, color: t.ink });
            box(ctx, x, y + 60, colW, 104, 10, t.inset);
            ledText(ctx, t, value, x + colW - 16, y + 82, 66, colW - 32, t.led);
        });

        // Answer lamps, 10 per row: amber for right, red for missed, plus a drawn check or
        // cross, so the row reads without colour too
        if (data.grid?.length) {
            y += 200;
            const size = 64, step = (inner + 56 - size) / 9;
            data.grid.slice(0, 20).forEach((ok, i) => {
                const gx = PAD - 28 + (i % 10) * step;
                const gy = y + Math.floor(i / 10) * (size + 16);
                box(ctx, gx, gy, size, size, 8, ok ? t.led : t.red);
                drawMark(ctx, ok, gx, gy, size, t.ink);
            });
        }

        // Footer plate: where to play
        box(ctx, PAD - 28, H - 168, inner + 56, 104, 14, t.plate);
        ctx.textBaseline = 'alphabetic';
        ctx.font = `800 44px ${t.plateFont}`;
        const lead = 'BEAT ME: ';
        const leadW = ctx.measureText(lead).width;
        ctx.fillStyle = t.ink;
        ctx.fillText(lead, PAD, H - 100);
        fitText(ctx, data.host, PAD + leadW, H - 100, { weight: 800, size: 44, family: t.plateFont, maxW: inner - leadW, color: t.bg });

        return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    }

    return { render };
})();
