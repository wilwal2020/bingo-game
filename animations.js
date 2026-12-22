/* ═══════════════════════════════════════════════
   BINGO ANIMATIONS
   The selectable animations for the board, the big ball, the counter, the
   click effects and the confetti. script.js decides WHEN one plays and which
   one is chosen; this file only knows how each of them looks.

   Everything that moves does so with transform and opacity, so the iPad's GPU
   can run it alone. The fills and the confetti draw on a canvas.
   ═══════════════════════════════════════════════ */
window.BingoFx = (function () {
    'use strict';

    const TAU   = Math.PI * 2;
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const rnd   = (a, b) => a + Math.random() * (b - a);
    const pick  = a => a[Math.floor(Math.random() * a.length)];

    const EASE = {
        out:  'cubic-bezier(.16,.84,.3,1)',
        in:   'cubic-bezier(.6,.02,.9,.4)',
        io:   'ease-in-out',
        back: 'cubic-bezier(.34,1.56,.64,1)',
    };

    function make(cls, html = '', css = '') {
        const e = document.createElement('div');
        e.className     = cls;
        e.innerHTML     = html;
        e.style.cssText = css;
        return e;
    }

    // Theme colours are set on <body> (see applyThemeColors). Read from there,
    // not as computed styles, which would make the browser restyle first.
    const themeColor = name => document.body.style.getPropertyValue(name).trim();

    // ── Bookkeeping ──────────────────────────────────
    // Animations and helper elements are remembered on the element they belong
    // to (the "host"), so clear(host) can end them early: on undo, on a theme
    // switch, or when the next number comes before the last one has finished.
    function play(host, el, frames, duration, opt = {}) {
        const a = el.animate(frames, { duration, fill: 'backwards', ...opt });
        if (host) {
            const list = host._fxAnims || (host._fxAnims = new Set());
            list.add(a);
            a.addEventListener('finish', () => list.delete(a));
        }
        return a;
    }

    // Same, for a helper element that is removed when its animation ends.
    function once(host, el, frames, duration, opt = {}) {
        const a = play(host, el, frames, duration, { fill: 'both', ...opt });
        if (host) (host._fxTemp || (host._fxTemp = new Set())).add(el);
        a.addEventListener('finish', () => {
            el.remove();
            if (host) host._fxTemp.delete(el);
        });
        return a;
    }

    function clear(host) {
        if (host._fxTemp)  { host._fxTemp.forEach(e => e.remove()); host._fxTemp.clear(); }
        if (host._fxAnims) { [...host._fxAnims].forEach(a => a.cancel()); host._fxAnims.clear(); }
        host.style.transformOrigin = '';
    }

    // ── Shared drawings ──────────────────────────────
    // Ink splat: a soft blob with a few loose droplets. Same seed, same shape.
    function splat(seed) {
        const n = 11;
        const r = i => { const v = Math.sin(seed * 12.9 + (i % n) * 78.2) * 43758.5; return v - Math.floor(v); };
        const pts = [], drops = [];
        for (let i = 0; i < n; i++) {
            const a = (i + r(i) * .35) / n * TAU, m = 29 + r(i + 3) * 10;
            pts.push([50 + Math.cos(a) * m, 50 + Math.sin(a) * m]);
            if (r(i + 5) > .62) {
                drops.push(`<circle cx="${(50 + Math.cos(a) * 44).toFixed(1)}" cy="${(50 + Math.sin(a) * 44).toFixed(1)}" r="${(1.8 + r(i) * 3).toFixed(1)}"/>`);
            }
        }
        const mid = (a, b) => `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`;
        const d = 'M' + mid(pts[n - 1], pts[0])
            + pts.map((p, i) => `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${mid(p, pts[(i + 1) % n])}`).join('');
        return `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${d}Z"/>${drops.join('')}</svg>`;
    }

    // ── 1. Hovering over a number ────────────────────
    // Voks, Kule and Løft are plain CSS, chosen by data-num-hover on <html>.
    // Naboer also needs to know which numbers lie around the one pointed at.
    let hovered = null, near = [];

    function clearNear() {
        near.forEach(b => { b.classList.remove('fx-near', 'fx-next'); b.style.removeProperty('--fx-s'); });
        near = [];
        hovered = null;
    }

    function hoverNear(ball) {
        if (ball === hovered) return;
        clearNear();
        if (!ball || ball.classList.contains('clicked')) return;
        hovered = ball;
        // Measured on screen, in cells, so it holds for both grid layouts.
        const at = ball.getBoundingClientRect();
        const all = [...document.querySelectorAll('.balls[data-num]')]
            .map(b => [b, b.getBoundingClientRect()]);
        all.forEach(([b, r]) => {
            if (b === ball || !Number(b.dataset.num) || b.classList.contains('clicked')) return;
            const d = Math.hypot((r.left - at.left) / at.width, (r.top - at.top) / at.height);
            if (d > 2.3) return;
            b.style.setProperty('--fx-s', d < 1.1 ? 1.28 : d < 1.5 ? 1.17 : 1.07);
            b.classList.add('fx-near');
            if (d < 1.5) b.classList.add('fx-next');
            near.push(b);
        });
    }

    function initHover() {
        const grid = document.querySelector('.ball-grid');
        if (!grid) return;
        grid.addEventListener('pointerover', e => {
            if (e.pointerType !== 'mouse' || document.documentElement.dataset.numHover !== 'naboer') return;
            const ball = e.target.closest('.balls');
            hoverNear(ball && Number(ball.dataset.num) ? ball : null);
        });
        grid.addEventListener('pointerleave', clearNear);
    }

    function setHover(style) {
        document.documentElement.dataset.numHover = style;
        clearNear();
    }

    // ── 2. Clicking a number ─────────────────────────
    const CLICK = {
        // Slams down like a stamp and splashes ink.
        stempel(ball, inner) {
            const ink = make('', splat(Number(ball.dataset.num) || 1)).firstChild;
            ink.setAttribute('class', 'fx-splat');
            ball.prepend(ink);          // before the digit, so the digit stays on top
            once(ball, ink, [
                { transform: 'scale(.2)',  opacity: .95 },
                { transform: 'scale(1.05)', opacity: .8, offset: .3, easing: 'ease-in' },
                { transform: 'scale(1.15)', opacity: 0 },
            ], 620, { delay: 190 });
            const dark = themeColor('--primary-color');
            play(ball, inner, [{ color: dark }, { color: dark, offset: .55 }, { color: themeColor('--accent-color') }],
                560, { delay: 190, fill: 'none' });
            play(ball, inner, [
                { transform: 'scale(2.8) rotate(-16deg)', opacity: 0, easing: EASE.in },
                { transform: 'scale(.8)',   opacity: 1, offset: .42, easing: 'ease-out' },
                { transform: 'scale(1.22)', opacity: 1, offset: .66, easing: 'ease-in-out' },
                { transform: 'scale(1.05)', opacity: 1 },
            ], 480);
        },
        // Flips around with the new colour on the back.
        snu(ball, inner) {
            const grey = themeColor('--balls-color'), P = 'perspective(5em) ';
            play(ball, inner, [{ color: grey }, { color: grey }], 170);
            play(ball, inner, [
                { transform: P + 'rotateY(0) scale(1.1)', easing: 'ease-in' },
                { transform: P + 'rotateY(90deg) scale(1.35)',  offset: .33,  easing: 'step-end' },
                { transform: P + 'rotateY(-90deg) scale(1.35)', offset: .331, easing: EASE.out },
                { transform: P + 'rotateY(16deg) scale(1.15)',  offset: .75,  easing: 'ease-in-out' },
                { transform: P + 'rotateY(0) scale(1.05)' },
            ], 520);
        },
    };

    // False when the style is one of the CSS ones, which script.js plays itself.
    function click(style, ball) {
        clearNear();
        clear(ball);
        const inner = ball.querySelector(':scope > .ball-inner');
        if (!CLICK[style] || !inner) return false;
        CLICK[style](ball, inner);
        return true;
    }

    // ── 3. New number in the big ball ────────────────
    // `old` is a still copy of the ball as it looked with the previous number.
    const BALL = {
        // The old ball rolls out to the right, the new one rolls in from the left.
        trommel(big, old) {
            once(big, old, [
                { transform: 'none', easing: EASE.in },
                { transform: 'translateX(125%) rotate(143deg)' },
            ], 420);
            play(big, big, [
                { transform: 'translateX(-130%) rotate(-149deg)', easing: 'cubic-bezier(.2,.65,.35,1)' },
                { transform: 'translateX(7%) rotate(8deg)',     offset: .68, easing: EASE.io },
                { transform: 'translateX(-2.5%) rotate(-3deg)', offset: .86, easing: EASE.io },
                { transform: 'none' },
            ], 860, { delay: 130 });
        },
        // Falls from above and bounces.
        dropp(big, old) {
            once(big, old, [
                { transform: 'none', opacity: 1, easing: EASE.in },
                { transform: 'translateY(90%)', opacity: 1, offset: .75 },
                { transform: 'translateY(135%)', opacity: 0 },
            ], 300);
            const down = 'cubic-bezier(.55,0,.9,.5)', up = 'cubic-bezier(.1,.5,.45,1)';
            big.style.transformOrigin = '50% 100%';
            play(big, big, [
                { transform: 'translateY(-135%) scale(.94,1.08)', easing: down },
                { transform: 'translateY(0) scale(1.14,.82)',    offset: .34, easing: up },
                { transform: 'translateY(-26%) scale(.97,1.04)', offset: .54, easing: down },
                { transform: 'translateY(0) scale(1.07,.92)',    offset: .72, easing: up },
                { transform: 'translateY(-7%) scale(1)',         offset: .85, easing: down },
                { transform: 'none' },
            ], 1000, { delay: 140 }).addEventListener('finish', () => { big.style.transformOrigin = ''; });
        },
        // The old ball cracks open around the new one.
        kapsel(big, old) {
            const lower = copyCanvasInto(old, old.cloneNode(true));
            old.after(lower);
            [[old, 'inset(0 0 50% 0)', -1], [lower, 'inset(50% 0 0 0)', 1]].forEach(([half, clip, s]) => {
                half.style.clipPath = clip;
                once(big, half, [
                    { transform: 'none' },
                    { transform: 'rotate(-5deg)', offset: .1 },
                    { transform: 'rotate(5deg)',  offset: .22 },
                    { transform: 'none', offset: .3, easing: EASE.out },
                    { transform: `translateY(${s * 62}%) rotate(${s * 16}deg)`, opacity: 1, offset: .75 },
                    { transform: `translateY(${s * 78}%) rotate(${s * 20}deg)`, opacity: 0 },
                ], 900);
            });
            play(big, big, [{ transform: 'scale(.55)', easing: EASE.back }, { transform: 'none' }], 480, { delay: 270 });
        },
        // Calm: a soft pop and a streak of light.
        glans(big) {
            const streak = make('fx-streak');
            big.appendChild(streak);
            once(big, streak, [
                { transform: 'translateX(-260%) skewX(-18deg)', easing: EASE.io },
                { transform: 'translateX(260%) skewX(-18deg)' },
            ], 850, { delay: 120 });
            play(big, big.querySelector('#big-number-text'), [
                { transform: 'scale(.55)', opacity: 0, easing: EASE.back },
                { transform: 'none', opacity: 1 },
            ], 420);
            play(big, big, [
                { transform: 'none', easing: 'ease-out' },
                { transform: 'scale(1.045)', offset: .35, easing: EASE.io },
                { transform: 'none' },
            ], 520);
        },
    };
    const NEEDS_COPY = { trommel: true, dropp: true, kapsel: true };

    function copyCanvasInto(from, to) {
        const a = from.querySelector('canvas'), b = to.querySelector('canvas');
        if (a && b && a.width && a.height) b.getContext('2d').drawImage(a, 0, 0);
        return to;
    }

    // The old ball leaves inside a clipped layer over column 1, so it never
    // rolls across the counter next to it.
    function copyBall(big) {
        const column = big.offsetParent;
        let stage = column.querySelector(':scope > .fx-ball-stage');
        if (!stage) { stage = make('fx-ball-stage'); column.appendChild(stage); }
        const copy = make('fx-ball-copy', '<div class="fx-ball-copy-fill"></div><span></span>',
            `left:${big.offsetLeft}px;top:${big.offsetTop}px;width:${big.offsetWidth}px;height:${big.offsetHeight}px;`
            + `background-color:${getComputedStyle(big).backgroundColor}`);
        copy.lastChild.textContent = big.querySelector('#big-number-text').textContent;
        const src = big.querySelector('canvas');
        if (src && src.width && src.height) {
            const cv = document.createElement('canvas');
            cv.width = src.width; cv.height = src.height;
            copy.firstChild.appendChild(cv);
            copyCanvasInto(big, copy);
        }
        stage.appendChild(copy);
        return copy;
    }

    // swap() puts the new number in the ball. It runs after the old look has
    // been copied. False when the style is one of the CSS ones.
    function newBall(style, big, swap) {
        clear(big);
        const old = NEEDS_COPY[style] ? copyBall(big) : null;
        if (swap) swap();
        if (!BALL[style]) return false;
        BALL[style](big, old);
        return true;
    }

    // ── 4. Fill in the big ball ──────────────────────
    // Each draws one frame: p goes 0 → 1 over the whole fill, t is seconds,
    // ctx.fillStyle is already the fill colour and `back` is the colour behind.
    const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
    const DRIPS = (r => Array.from({ length: 7 }, (_, i) =>
        ({ x: (i + .5) / 7 + (r() - .5) * .05, a: .15 + r() * .85 })))(seeded(23));

    // Fills everything below the line y(x).
    function surf(c, w, h, y, alpha = 1) {
        c.globalAlpha = alpha;
        c.beginPath();
        c.moveTo(0, h + 2);
        for (let x = 0; x <= w + 2; x += 3) c.lineTo(x, y(x));
        c.lineTo(w + 2, h + 2);
        c.closePath();
        c.fill();
        c.globalAlpha = 1;
    }
    // 0 at the very start and end, so the ball starts empty and ends full.
    const edge = (p, k = 7) => Math.min(1, p * k, (1 - p) * k);
    const sine = (x, w, len, t, speed) => Math.sin((x / w + t * speed) / len * TAU);

    const FILL = {
        honning(c, w, h, p, t) {
            const base = h * (p * 1.12 - .06);
            const sway = Math.sin(Math.PI * clamp(p * 1.05, 0, 1)) * h * .3;
            c.beginPath();
            c.moveTo(0, 0);
            for (let x = 0; x <= w; x += 2) {
                let e = 0;
                for (const q of DRIPS) {
                    const u = Math.abs(x / w - q.x) / .068;
                    if (u < 1) e = Math.max(e, (q.a + .1 * Math.sin(t * 1.1 + q.x * 20)) * Math.pow(Math.cos(u * Math.PI / 2), .8));
                }
                c.lineTo(x, base + e * sway);
            }
            c.lineTo(w, 0);
            c.closePath();
            c.fill();
            if (p >= .85) return;
            c.beginPath();              // two drops that let go
            for (const i of [1, 4]) {
                const q = DRIPS[i], u = (t * .55 + i * .37) % 1, y = base + q.a * sway + u * u * h, r = w * .022;
                c.moveTo(q.x * w + r, y);
                c.arc(q.x * w, y, r, 0, TAU);
            }
            c.fill();
        },
        trippel(c, w, h, p, t) {
            const e = edge(p), y = h * (1 - p);
            [[.13, .045, .62, .26, .28], [.06, .04, .76, .38, .5], [0, .03, .9, .52, 1]].forEach(([lead, a, len, v, alpha]) =>
                surf(c, w, h, x => y - h * lead * e + sine(x, w, len, t, v) * h * a, alpha));
        },
        donning(c, w, h, p, t) {
            const e = edge(p, 5), y = h * (1 - p) + Math.sin(t * .9) * h * .012 * e;
            surf(c, w, h, x => y - h * .03 * e + sine(x, w, 1.7, t, .24) * h * .1 * e, .5);
            surf(c, w, h, x => y + sine(x, w, 1.3, t, .33) * h * .065 * e);
        },
        skum(c, w, h, p, t, back) {
            const e = edge(p), y = h * (1 - p), front = x => y + sine(x, w, .85, t, .5) * h * .034;
            surf(c, w, h, x => y + sine(x, w, .65, t, .344) * h * .055, .5);
            surf(c, w, h, front);
            c.strokeStyle = back;
            c.lineCap = 'round';
            [[.045, .016, .85], [.095, .01, .5]].forEach(([dy, lw, alpha]) => {
                c.globalAlpha = alpha * e;
                c.lineWidth = h * lw;
                c.beginPath();
                for (let x = 0; x <= w + 3; x += 3) c.lineTo(x, front(x) + h * dy + sine(x, w, .4, t, .3) * h * .006);
                c.stroke();
            });
            c.globalAlpha = 1;
        },
        mote(c, w, h, p, t) {
            const y = h * (1 - p * .54), a = .45 + .55 * edge(p, 5);
            for (const m of [0, 1]) {
                c.save();
                if (m) { c.translate(w, h); c.rotate(Math.PI); }
                surf(c, w, h, x => y + sine(x, w, .65, t + m * .7, .344) * h * .048 * a, .5);
                surf(c, w, h, x => y + sine(x, w, .85, t + m * .7, .5) * h * .03 * a);
                c.restore();
            }
        },
    };

    // ── 5. The counter ("Tall som har gått") ─────────
    const COUNT = {
        // Only the digits that change roll up.
        teller(circle, text, prev, next) {
            const n = String(next), o = String(prev).padStart(n.length, ' ');
            const box = make('fx-odo', [...n].map((d, i) => d === o[i]
                ? `<span><i>${d}</i></span>`
                : `<span data-ch><i${o[i] === ' ' ? ' style="opacity:0"' : ''}>${o[i] === ' ' ? d : o[i]}</i><i>${d}</i></span>`).join(''));
            circle.appendChild(box);
            play(circle, text, [{ opacity: 0 }, { opacity: 0 }], 640);
            [...box.querySelectorAll('[data-ch]')].reverse().forEach((s, i) => {
                const opt = { delay: i * 80, fill: 'both', easing: 'cubic-bezier(.3,1.4,.5,1)' };
                play(circle, s.children[0], [{ transform: 'none' }, { transform: 'translateY(-105%)' }], 460, opt);
                play(circle, s.children[1], [{ transform: 'translateY(105%)' }, { transform: 'none' }], 460, opt);
            });
            once(circle, box, [{ opacity: 1 }, { opacity: 1 }], 640);
        },
        // A +1 flies in and knocks the number up.
        pluss(circle, text, prev, next) {
            text.textContent = prev;
            circle._fxCount = setTimeout(() => { text.textContent = next; }, 400);
            const plus = make('fx-plus', '+1');
            circle.appendChild(plus);
            once(circle, plus, [
                { transform: 'translate(150%,120%) scale(.4)',  opacity: 0, easing: EASE.out },
                { transform: 'translate(125%,70%) scale(1.15)', opacity: 1, offset: .5, easing: EASE.in },
                { transform: 'translate(0,0) scale(.5)', opacity: .3 },
            ], 420);
            play(circle, text, [
                { transform: 'none', easing: 'ease-out' },
                { transform: 'translateY(-9%) scale(1.2)', easing: EASE.io },
                { transform: 'translateY(2%) scale(.97)',  easing: EASE.io },
                { transform: 'none' },
            ], 460, { delay: 400 });
        },
        // Marks shoot out clockwise around the ring.
        straler(circle, text) {
            const r = circle.offsetWidth / 2 + 14, box = make('fx-ticks', '<i></i>'.repeat(24));
            circle.appendChild(box);
            [...box.children].forEach((e, i) => {
                const a = `rotate(${i * 15}deg) `;
                play(circle, e, [
                    { transform: a + `translateY(${-r + 8}px) scaleY(.2)`, opacity: 0 },
                    { transform: a + `translateY(${-r - 5}px)`, opacity: 1, offset: .4 },
                    { transform: a + `translateY(${-r - 12}px) scaleY(.2)`, opacity: 0 },
                ], 420, { delay: i * 17, fill: 'both', easing: 'ease-out' });
            });
            once(circle, box, [{ opacity: 1 }, { opacity: 1 }], 860);
            play(circle, text, [{ transform: 'none' }, { transform: 'scale(1.1)' }, { transform: 'none' }], 460, { easing: EASE.io });
        },
    };

    // Sets the counter's text, and plays `style` if the number went up by one.
    // False when the style is one of the CSS ones.
    function count(style, circle, text, prev, next) {
        clearTimeout(circle._fxCount);
        text.textContent = next;
        if (!COUNT[style]) return false;
        if (prev !== next) {
            clear(circle);
            if (next === prev + 1) COUNT[style](circle, text, prev, next);
        }
        return true;
    }

    // ── 6. Click effects: (x, y) is the number's centre on screen ──
    let layer = null;
    function put(x, y, cls, html = '', css = '') {
        if (!layer) { layer = make(''); layer.id = 'fx-layer'; document.body.appendChild(layer); }
        const e = make(cls, html, `left:${x}px;top:${y}px;${css}`);
        layer.appendChild(e);
        return e;
    }
    const box = (w, h = w) => `width:${w}px;height:${h}px;margin:${-h / 2}px ${-w / 2}px;`;

    const RING = {
        tusjring(x, y) {
            const e = put(x, y, 'fx-marker', '<svg viewBox="0 0 100 100" aria-hidden="true"><path pathLength="1" '
                + 'd="M70 17C44 5 12 20 9 50C6 80 36 96 62 89C90 81 99 50 84 28C74 13 52 7 32 17"/></svg>');
            play(null, e.querySelector('path'), [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 380,
                { fill: 'both', easing: 'cubic-bezier(.4,.1,.3,1)' });
            once(null, e, [
                { opacity: 1, transform: 'scale(1)' },
                { opacity: 1, transform: 'scale(1)', offset: .72 },
                { opacity: 0, transform: 'scale(1.12)' },
            ], 1000);
        },
        solstraler(x, y) {
            for (let i = 0; i < 12; i++) {
                const a = `rotate(${i * 30}deg) `;
                once(null, put(x, y, 'fx-line', '', box(4, i % 2 ? 12 : 20)), [
                    { transform: a + 'translateY(-22px) scaleY(.2)', opacity: 1 },
                    { transform: a + 'translateY(-44px)', opacity: 1, offset: .45 },
                    { transform: a + 'translateY(-62px) scaleY(.1)', opacity: 0 },
                ], 520, { easing: EASE.out });
            }
        },
    };

    // `amount` is the "Antall" slider; 14 is its normal position.
    const pieces = (normal, amount) => Math.max(3, Math.round(normal * amount / 14));
    const BURST = {
        stjerner(x, y, amount) {
            const n = pieces(9, amount);
            for (let i = 0; i < n; i++) {
                const a = i / n * TAU + rnd(-.2, .2), d = rnd(48, 74), dx = Math.cos(a) * d, dy = Math.sin(a) * d;
                once(null, put(x, y, 'fx-star', '', box(rnd(12, 22))), [
                    { transform: 'scale(.2)', easing: EASE.out },
                    { transform: `translate(${dx}px,${dy}px) rotate(200deg)`, offset: .6, easing: 'ease-in' },
                    { transform: `translate(${dx * 1.12}px,${dy * 1.12}px) rotate(300deg) scale(0)` },
                ], 800);
            }
        },
        blekksprut(x, y, amount) {
            const n = pieces(9, amount);
            for (let i = 0; i < n; i++) {
                const a = i / n * TAU + rnd(-.25, .25), d = rnd(30, 62);
                const at = `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px)`;
                once(null, put(x, y, 'fx-ink', splat(i + rnd(1, 9)), box(rnd(10, 30))), [
                    { transform: 'scale(.3)', opacity: 1, easing: 'cubic-bezier(.1,.9,.3,1)' },
                    { transform: at, opacity: 1,  offset: .2 },
                    { transform: at, opacity: .9, offset: .6 },
                    { transform: at + ' scale(1.12)', opacity: 0 },
                ], 950);
            }
        },
        gnister(x, y, amount) {
            const n = pieces(18, amount);
            for (let i = 0; i < n; i++) {
                const a = `rotate(${i * 360 / n + rnd(-7, 7)}deg) `, d = rnd(46, 84);
                once(null, put(x, y, 'fx-line', '', box(3, 22)), [
                    { transform: a + 'translateY(-14px) scaleY(.4)', opacity: 1 },
                    { transform: a + `translateY(${-d}px)`, opacity: 1, offset: .5 },
                    { transform: a + `translateY(${-d - 12}px) scaleY(.05)`, opacity: 0 },
                ], rnd(320, 460), { easing: 'cubic-bezier(.1,.8,.3,1)' });
            }
        },
        innsug(x, y, amount) {
            const n = pieces(14, amount);
            const at = (angle, d) => `translate(${Math.cos(angle) * d}px,${Math.sin(angle) * d}px)`;
            for (let i = 0; i < n; i++) {
                const a = i / n * TAU, from = rnd(58, 80), to = rnd(34, 56);
                once(null, put(x, y, 'fx-dot', '', box(7)), [
                    { transform: at(a, from) + ' scale(.3)', opacity: 0 },
                    { transform: at(a + .6, from * .72), opacity: 1, offset: .22, easing: 'ease-in' },
                    { transform: at(a + 1.5, 5), opacity: 1, offset: .5, easing: EASE.out },
                    { transform: at(a, to) + ' scale(.1)', opacity: 0 },
                ], 760);
            }
        },
    };

    const FLIGHT_MS = 480;              // how long the big ball waits for Flytur
    const GHOST = {
        // The number flies over to the big ball.
        flytur(x, y, num, target) {
            const r = target.getBoundingClientRect();
            const dx = r.left + r.width / 2 - x, dy = r.top + r.height / 2 - y;
            const size = clamp(r.width / 60, .7, 3.4), up = Math.max(50, Math.abs(dx) * .22), frames = [];
            for (let i = 0; i <= 16; i++) {
                const u = i / 16, e = u * u * (3 - 2 * u);
                frames.push({
                    transform: `translate(${dx * e}px,${dy * e - Math.sin(e * Math.PI) * up}px) scale(${1 + (size - 1) * e})`,
                    opacity: u > .9 ? .4 : 1,
                });
            }
            once(null, put(x, y, 'fx-fly', num), frames, FLIGHT_MS + 40);
        },
        // Outlined copies grow away from it.
        ekko(x, y, num) {
            for (let i = 0; i < 4; i++) {
                once(null, put(x, y, 'fx-echo', num), [
                    { transform: 'scale(1)', opacity: .95 },
                    { transform: `scale(${2.9 - i * .3})`, opacity: 0 },
                ], 850, { delay: i * 110, easing: EASE.out });
            }
        },
    };

    // ── 7. Confetti ──────────────────────────────────
    // One canvas over the screen. Sizes follow the screen height. `amount` is
    // the "Mengde" slider; 100 is its normal position.
    const COLORS = ['#f0c030', '#ff4444', '#00aeff', '#ff0096', '#44ff88', '#ffffff', '#ff8800', '#cc44ff'];

    const CONFETTI = {
        // Two cannons fire from the bottom corners.
        kanoner(W, H, amount) {
            const end = 4.8, wide = Math.max(1, W / H * .8);
            const papers = Array.from({ length: Math.round(170 * amount / 100) }, (_, i) => {
                const left = i % 2, v = rnd(1.1, 2.3) * H, a = rnd(.95, 1.35);
                return {
                    x: left ? 0 : W, y: H, vx: Math.cos(a) * v * (left ? 1 : -1) * wide, vy: -Math.sin(a) * v,
                    w: rnd(.008, .016) * H, h: rnd(.005, .01) * H, c: pick(COLORS),
                    rot: rnd(0, 6), vr: rnd(-5, 5), flip: rnd(0, 6), vf: rnd(6, 14), born: (i % 3) * .28,
                };
            });
            return { end, frame(c, t, dt) {
                const g = .75 * H, drag = Math.exp(-1.5 * dt);
                const alpha = clamp((end - t) / .7, 0, 1);
                for (const p of papers) {
                    if (t < p.born) continue;
                    p.vx *= drag;
                    p.vy  = p.vy * drag + g * dt;
                    p.x  += (p.vx + Math.sin(p.flip * .5) * g * .06) * dt;
                    p.y  += p.vy * dt;
                    p.rot += p.vr * dt;
                    p.flip += p.vf * dt;
                    if (p.y > H + 20) continue;
                    const f = Math.cos(p.flip);
                    c.save();
                    c.globalAlpha = alpha;
                    c.translate(p.x, p.y);
                    c.rotate(p.rot);
                    c.scale(1, f);
                    c.fillStyle = p.c;
                    c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
                    if (f < 0) { c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
                    c.restore();
                }
            } };
        },
        // Curly paper streamers fall slowly.
        serpentiner(W, H, amount) {
            const end = 5.2, n = Math.max(4, Math.round(18 * amount / 100)), step = .028;
            const ribbons = Array.from({ length: n }, (_, i) => ({
                x: (i + rnd(.1, .9)) / n * W, c: COLORS[i % 7], v: rnd(.3, .46) * H, born: rnd(0, 1.1),
                a: rnd(.02, .045) * H, f: rnd(5, 8), w: rnd(.009, .014) * H,
            }));
            return { end, frame(c, t) {
                c.lineCap = 'round';
                c.globalAlpha = clamp((end - t) / .8, 0, 1);
                for (const s of ribbons) {
                    const at = k => {
                        const u = t - s.born - k * step;
                        return [s.x + Math.sin(u * s.f) * s.a * (1 + k * .02) + Math.sin(u * 1.3) * s.a, u * s.v];
                    };
                    for (let j = 0; j < 30; j++) {
                        if (t - s.born - (j + 1) * step < 0) break;
                        const z = Math.cos((t - s.born - j * step) * s.f);
                        c.lineWidth = s.w * (.45 + .55 * Math.abs(z));
                        c.strokeStyle = s.c;
                        c.beginPath();
                        c.moveTo(...at(j));
                        c.lineTo(...at(j + 1));
                        c.stroke();
                        if (z < 0) { c.strokeStyle = 'rgba(0,0,0,.3)'; c.stroke(); }   // the ribbon's back
                    }
                }
                c.globalAlpha = 1;
            } };
        },
    };

    let stopConfetti = null;
    function confetti(style, amount) {
        if (stopConfetti) stopConfetti();
        if (!CONFETTI[style]) return false;
        const cv = document.createElement('canvas'), W = window.innerWidth, H = window.innerHeight;
        const q  = Math.min(window.devicePixelRatio || 1, 1.5);
        cv.id = 'fx-confetti';
        cv.width = W * q; cv.height = H * q;
        document.body.appendChild(cv);
        const c = cv.getContext('2d'), sim = CONFETTI[style](W, H, amount);
        let t = 0, last = performance.now(), raf = 0;
        stopConfetti = () => { cancelAnimationFrame(raf); cv.remove(); stopConfetti = null; };
        const step = now => {
            const dt = clamp((now - last) / 1000, 0, .033);
            last = now;
            t += dt;
            if (t > sim.end) { stopConfetti(); return; }
            c.setTransform(q, 0, 0, q, 0, 0);
            c.clearRect(0, 0, W, H);
            sim.frame(c, t, dt);
            raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
        return true;
    }

    document.addEventListener('DOMContentLoaded', initHover);

    return {
        clear, setHover, click, newBall, count, confetti,
        fill:  FILL,
        ring:  RING,
        burst: BURST,
        ghost: GHOST,
        FLIGHT_MS,
        // Set by the effects module in script.js: the chosen click animation,
        // and whether a clicked number flies to the big ball first.
        clickStyle: 'stempel',
        flies: false,
    };
})();
