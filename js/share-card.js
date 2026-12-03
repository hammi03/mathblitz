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
            hit: v('hit'), miss: v('miss'), line: v('hairline-2'),
            num: v('font-num'), ui: v('font-ui'),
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
                document.fonts.load(`400 100px ${t.num}`),   // Lilita One has one weight: never ask for bold
                document.fonts.load(`400 40px ${t.ui}`),
                document.fonts.load(`700 40px ${t.ui}`),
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

    // Draws text at the largest size up to `size` that fits into maxW
    function fitText(ctx, text, x, y, { weight, size, family, maxW, color }) {
        let px = size;
        ctx.font = `${weight} ${px}px ${family}`;
        while (px > 12 && ctx.measureText(text).width > maxW) {
            px -= 2;
            ctx.font = `${weight} ${px}px ${family}`;
        }
        ctx.fillStyle = color;
        ctx.fillText(text, x, y);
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

        // Logo row
        let y = PAD;
        if (mark) ctx.drawImage(mark, PAD, y, 110, 100);
        const nameX = PAD + (mark ? 134 : 0);
        fitText(ctx, 'QuantQuiz', nameX, y + 6, { weight: 400, size: 96, family: t.num, maxW: W - PAD - nameX, color: t.text });

        // Mode + date
        y += 180;
        fitText(ctx, data.title, PAD, y, { weight: 700, size: 48, family: t.ui, maxW: inner, color: t.text });
        if (data.date) fitText(ctx, data.date, PAD, y + 64, { weight: 400, size: 40, family: t.ui, maxW: inner, color: t.muted });

        // Hero panel: the number people compare
        y += 140;
        ctx.fillStyle = t.surface;
        roundRect(ctx, PAD - 28, y, inner + 56, 370, 48);
        ctx.fill();
        fitText(ctx, data.headline, PAD + 8, y + 40, { weight: 400, size: 240, family: t.num, maxW: inner - 16, color: t.hit });
        fitText(ctx, data.headlineLabel, PAD + 12, y + 296, { weight: 700, size: 40, family: t.ui, maxW: inner - 24, color: t.muted });

        // Stats row, columns split by hairlines
        y += 420;
        const colW = inner / data.stats.length;
        data.stats.forEach(([label, value], i) => {
            const x = PAD + i * colW + (i > 0 ? 24 : 0);
            const w = colW - (i > 0 ? 24 : 0) - 12;
            if (i > 0) {
                ctx.fillStyle = t.line;
                ctx.fillRect(PAD + i * colW, y, 3, 124);
            }
            fitText(ctx, label, x, y, { weight: 400, size: 36, family: t.ui, maxW: w, color: t.muted });
            fitText(ctx, value, x, y + 46, { weight: 400, size: 84, family: t.num, maxW: w, color: t.text });
        });

        // Answer grid, 10 per row: colour plus a ✓ / ✗, so it reads without colour too
        if (data.grid?.length) {
            y += 170;
            const size = 64, gap = 16;
            ctx.textAlign = 'center';
            data.grid.slice(0, 20).forEach((ok, i) => {
                const gx = PAD + (i % 10) * (size + gap);
                const gy = y + Math.floor(i / 10) * (size + gap);
                ctx.fillStyle = ok ? t.hit : t.miss;
                roundRect(ctx, gx, gy, size, size, 14);
                ctx.fill();
                ctx.font = `700 38px ${t.ui}`;
                ctx.fillStyle = t.bg;
                ctx.fillText(ok ? '✓' : '✗', gx + size / 2, gy + 13);
            });
            ctx.textAlign = 'left';
        }

        // Footer band: where to play
        ctx.fillStyle = t.surface;
        ctx.fillRect(0, H - 150, W, 150);
        ctx.textBaseline = 'alphabetic';
        ctx.font = `700 40px ${t.ui}`;
        const lead = 'Beat me: ';
        const leadW = ctx.measureText(lead).width;
        ctx.fillStyle = t.text;
        ctx.fillText(lead, PAD, H - 60);
        fitText(ctx, data.host, PAD + leadW, H - 60, { weight: 700, size: 40, family: t.ui, maxW: inner - leadW, color: t.hit });

        return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    }

    return { render };
})();
