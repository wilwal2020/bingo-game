/* =====================================================
   PANELS - builds the coupon look around the existing dialogs (panels.css).
   Every element keeps its id, so all the wiring in script.js still applies.
   Loaded after script.js, before the app starts on DOMContentLoaded.
   ===================================================== */
(() => {
    const $ = id => document.getElementById(id);
    const make = (tag, cls, html = '') => {
        const el = document.createElement(tag);
        if (cls) el.className = cls;
        el.innerHTML = html;
        return el;
    };
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const animate = (el, frames, ms, easing = 'ease-out') =>
        (el && el.animate && !still.matches) ? BingoFx.start(el.animate(frames, { duration: ms, easing })) : null;

    // ── Colours, worked out from the active theme ──────
    const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const css = c => `rgb(${c.map(Math.round).join(',')})`;
    const mix = (a, b, t) => a.map((v, i) => v * t + b[i] * (1 - t));   // t parts a, the rest b
    const lum = c => c.reduce((sum, v, i) => {
        v /= 255;
        return sum + (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4) * [.2126, .7152, .0722][i];
    }, 0);
    const contrast = (a, b) => {
        const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
        return (x + .05) / (y + .05);
    };
    const WHITE = [255, 255, 255], BLACK = [0, 0, 0];
    const hsl = ([r, g, b]) => {
        r /= 255; g /= 255; b /= 255;
        const hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2;
        const h = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
        return [h * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
    };
    const fromHsl = (h, s, l) => {
        const a = s * Math.min(l, 1 - l);
        return [0, 8, 4].map(n => {
            const k = (n + h / 30) % 12;
            return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
        });
    };
    // Button and line colours picked by eye for the five built-in themes. A
    // plain darkening turns yellow olive and peach grey.
    const PICKED = {
        '#f1b924/#101c2d': ['#223c63'],
        '#007bff/#0c0d32': ['#0b2f73'],
        '#ffdd00/#121216': ['#4a3606'],
        '#ff0095/#140c27': ['#4d1149'],
        '#ffcd9e/#16161d': ['#51331f', '#f08c3c'],
    };
    let accent = [241, 185, 36], well = BLACK, on = BLACK;

    function applyColours() {
        const read = (name, fallback) => {
            const v = document.body.style.getPropertyValue(name).trim().toLowerCase();
            return /^#[0-9a-f]{6}$/.test(v) ? v : fallback;
        };
        const accentHex = read('--accent-color', '#f1b924'), primaryHex = read('--primary-color', '#101c2d');
        accent = rgb(accentHex);
        let paper = rgb(primaryHex);
        // The text on it is light, so a light background colour is taken down.
        const [ph, ps, pl] = hsl(paper);
        if (pl > .2) paper = fromHsl(ph, Math.min(ps, .6), .16);

        const [btnHex, traceHex] = PICKED[`${accentHex}/${primaryHex}`] || [];
        const [h, s, l] = hsl(accent);
        const btn = btnHex ? rgb(btnHex)
            : s > .15 ? fromHsl(h, Math.max(.3, Math.min(.75, s)), .2) : fromHsl(ph, Math.min(ps, .5), .26);
        const trace = traceHex ? rgb(traceHex) : (l > .72 && s > .15) ? fromHsl(h, .8, .6) : accent;
        const winner = rgb(read('--winner-color', '#f0c030')), bad = [255, 138, 138];
        on = contrast(accent, paper) >= 3 ? paper : contrast(accent, WHITE) > contrast(accent, BLACK) ? WHITE : BLACK;
        well = mix(paper, BLACK, .72);

        const vars = {
            paper, on, btn, well,
            btn2: mix(btn, WHITE, .86),
            rule: mix(trace, paper, .3),
            edge: mix(trace, paper, .6),
            slip: mix(paper, btn, .66),
            num:  mix(accent, [201, 206, 216], .22),
            badbg: mix(bad, paper, .24),
            gold: fromHsl(hsl(winner)[0], .78, .15),
            goldline: fromHsl(hsl(winner)[0], .7, .3),
        };
        Object.entries(vars).forEach(([k, v]) => document.body.style.setProperty(`--kp-${k}`, css(v)));
    }
    window.addEventListener('accentchange', applyColours);
    applyColours();

    // Frequency grid: from the dark field colour (called least) up to the
    // full accent (called most), with whichever of dark and white digits reads best on it.
    window.BingoPanels = {
        heat(value, max, min) {
            const t = max > min ? ((value - min) / (max - min)) ** 1.25 : max > 0 ? 1 : 0;
            const bg = mix(accent, well, t);
            const fg = contrast(bg, WHITE) >= contrast(bg, BLACK) ? '#fff' : '#0b0d12';
            return { bg: css(bg), fg };
        },
        // The graph's guide lines
        rule: () => document.body.style.getPropertyValue('--kp-rule').trim(),
    };

    // ── Building the windows ───────────────────────────
    const WINDOWS = {
        'settings-modal':    ['Innstillinger', 'settings-close'],
        'funfact-modal':     ['Fun facts', 'funfact-close'],
        'bingoview-modal':   ['BingoView', 'bingoview-close-btn'],
        'error-log-modal':   ['Feil-logg', 'error-log-close'],
        'viewer-modal':      ['Sesjoner', 'viewer-close'],
        'stats-modal':       ['Sesjoner', 'stats-close'],
        'graph-modal':       ['Sesjoner', 'graph-close'],
        'frequency-modal':   ['Sesjoner', 'frequency-close'],
        'leaderboard-modal': ['Sesjoner', 'leaderboard-close'],
    };
    Object.entries(WINDOWS).forEach(([id, [title, closeId]]) => {
        const overlay = $(id), modal = overlay.querySelector('.modal'), close = $(closeId);
        const body = make('div', 'kp-body');
        body.append(...modal.childNodes);
        const stub = make('div', 'kp-stub', `<button type="button" class="kp-x" aria-label="Lukk"></button><h2>${title}</h2>`);
        stub.firstChild.addEventListener('click', () => close.click());
        modal.append(stub, body);
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-label', title);
        // The ✕ replaces "Lukk"; hide the row too when nothing else is in it.
        const row = close.closest('.modal-buttons');
        (row && row.children.length === 1 ? row : close).classList.add('kp-hide');
        overlay.classList.add('kp', 'kp-win');
    });
    document.querySelectorAll('.modal-overlay:not(.kp)').forEach(overlay => {
        if (overlay.querySelector('.modal')) overlay.classList.add('kp', 'kp-slip');
    });

    // ── Tabs ───────────────────────────────────────────
    const asTab = btn => {
        const label = make('span');
        label.textContent = btn.textContent;
        btn.replaceChildren(label);
        btn.classList.add('kp-tab');
    };
    // Slide the accent block from one tab to another, and bring the content
    // in from that side.
    function slideTabs(bar, from, to, content) {
        const dir = Math.sign(to.offsetLeft + to.offsetTop * 9 - from.offsetLeft - from.offsetTop * 9) || 1;
        if (content) {
            content.style.setProperty('--dir', dir);
            content.classList.remove('kp-slide');
            void content.offsetWidth;
            content.classList.add('kp-slide');
            BingoFx.hold(content);      // its content is filled in first
        }
        bar.querySelectorAll('.kp-ink').forEach(el => el.remove());
        if (still.matches || !bar.animate) return;
        const ink = make('i', 'kp-ink');
        ink.style.width = to.offsetWidth + 'px';
        ink.style.height = to.offsetHeight + 'px';
        bar.appendChild(ink);
        bar.classList.add('sliding');
        const at = (el, more = '') => `translate(${el.offsetLeft}px, ${el.offsetTop}px)${more}`;
        const run = animate(ink, [
            { transform: at(from) },
            { transform: at(to, ' scale(1.05, .92)'), offset: .72 },
            { transform: at(to) },
        ], 260, 'cubic-bezier(.3,.7,.3,1)');
        const done = () => {
            ink.remove();
            if (!bar.querySelector('.kp-ink')) bar.classList.remove('sliding');
        };
        run.onfinish = run.oncancel = done;
    }

    // Settings: the side list becomes a row of tabs, export/import sits below.
    const nav = document.querySelector('.settings-nav');
    nav.classList.add('kp-tabs');
    nav.querySelectorAll('.settings-nav-item').forEach(asTab);
    const io = document.querySelector('.settings-io-menu');
    io.classList.add('kp-io');
    document.querySelector('.settings-layout').append(io);
    nav.addEventListener('click', e => {
        const to = e.target.closest('.kp-tab');
        const from = nav.querySelector('.kp-tab.active');
        if (!to || !from || to === from) return;
        slideTabs(nav, from, to, $(to.dataset.panel));
    }, true);   // before the click itself moves .active

    // Saved sessions: the list, statistics, graph, frequency and leaderboard
    // share one row of tabs. Only one of the five is open at a time.
    const SESSION_TABS = [
        ['viewer-modal',      'Sesjoner',   'nav-statistikk'],
        ['stats-modal',       'Statistikk', 'stats-btn'],
        ['graph-modal',       'Graf',       'graph-btn'],
        ['frequency-modal',   'Frekvens',   'frequency-btn'],
        ['leaderboard-modal', 'Ledertavle', 'leaderboard-btn'],
    ];
    SESSION_TABS.forEach(([id]) => {
        const top = make('div', 'kp-top'), bar = make('div', 'kp-tabs');
        SESSION_TABS.forEach(([target, label, opener]) => {
            const tab = make('button', 'kp-tab' + (target === id ? ' active' : ''), `<span>${label}</span>`);
            tab.type = 'button';
            if (target !== id) tab.addEventListener('click', () => switchTo(id, target, opener));
            bar.append(tab);
        });
        top.append(bar);
        const page = make('div', 'kp-page');
        const body = $(id).querySelector('.kp-body');
        page.append(...body.childNodes);
        body.append(top, page);
    });
    document.querySelector('#viewer-modal .kp-top').append(document.querySelector('.viewer-io-menu'));

    function switchTo(fromId, toId, opener) {
        const from = $(fromId), to = $(toId);
        to.classList.add('kp-switch');            // no window opening, just the content
        $(opener).click();
        from.style.display = 'none';
        const bar = to.querySelector('.kp-tabs');
        const index = id => SESSION_TABS.findIndex(t => t[0] === id);
        slideTabs(bar, bar.children[index(fromId)], bar.children[index(toId)], to.querySelector('.kp-page'));
    }

    // ── Regrouping inside the windows ──────────────────
    const strip = make('div', 'kp-strip');
    const averages = document.querySelector('.viewer-averages');
    averages.before(strip);
    strip.append(averages, $('win-odds'));

    const graphBar = make('div', 'kp-graphbar');
    const mode = document.querySelector('.graph-mode-toggle');
    mode.before(graphBar);
    graphBar.append(mode, document.querySelector('.graph-window'));

    const bv = $('bingoview-modal').querySelector('.kp-body');
    const cols = make('div', 'kp-cols'), left = make('div', 'kp-col'), right = make('div', 'kp-col');
    left.append(bv.querySelector('.bv-field-group'), bv.querySelector('.bv-custom-code-row'));
    right.append($('bv-phones-section'), bv.querySelector('.bv-settings-dropdown'));
    cols.append(left, right);
    bv.querySelector('.modal-subtitle').remove();
    bv.prepend(cols);

    // ── Opening ────────────────────────────────────────
    const overlays = document.querySelectorAll('.kp');
    const openNow = new WeakSet();
    const watchOpen = new MutationObserver(list => list.forEach(({ target }) => {
        const open = target.style.display !== 'none';
        if (open === openNow.has(target)) return;
        if (!open) {
            openNow.delete(target);
            target.classList.remove('kp-opening', 'kp-switch');
            target.querySelectorAll('.kp-slide').forEach(el => el.classList.remove('kp-slide'));
            return;
        }
        openNow.add(target);
        if (target.classList.contains('kp-switch')) return;
        target.classList.add('kp-opening');
        BingoFx.hold(target);
    }));
    overlays.forEach(o => {
        watchOpen.observe(o, { attributes: true, attributeFilter: ['style'] });
        // Drop the class once played, so nothing keeps an animated layer alive.
        o.addEventListener('animationend', e => {
            if (e.animationName === 'kpOpen' || e.animationName === 'kpSlip') o.classList.remove('kp-opening');
            if (e.animationName === 'kpSlide') e.target.classList.remove('kp-slide');
        });
    });

    // ── Presses ────────────────────────────────────────
    const PRESSABLE = '.modal-btn, .kp-tab, .bv-new-game-btn, .viewer-io-item, .player-chip, .add-win-preset-btn,'
        + ' .upload-cat-item, .viewer-filter-all-btn, .graph-mode-btn, .settings-theme-btn, .color-preset-save-btn,'
        + ' .color-preset-load-btn, .player-add-win-btn, .rekke-adjust-btn, .sound-mute-btn, .viewer-io-toggle';
    document.addEventListener('pointerdown', e => {
        const btn = e.target.closest && e.target.closest(PRESSABLE);
        if (!btn || btn.disabled || !btn.closest('.kp') || still.matches || !btn.animate) return;
        const r = btn.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
        const reach = Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y)) / 20;
        const press = make('span', 'kp-press', `<i style="left:${x}px;top:${y}px"></i>`);
        btn.append(press);
        press.firstChild.animate([
            { transform: 'scale(.2)', opacity: .42 },
            { transform: `scale(${reach})`, opacity: 0 },
        ], { duration: 420, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => press.remove();
    });

    // A switch being stamped: a ring of ink is pressed out from under it.
    document.addEventListener('change', e => {
        const box = e.target;
        if (box.matches('.kp select')) {
            animate(box, [{ transform: 'scale(.95)' }, { transform: 'scale(1.03)', offset: .5 }, { transform: 'none' }], 220);
            return;
        }
        if (!box.matches('.kp .settings-toggle input') || !box.checked || still.matches) return;
        const ring = make('i', 'kp-ring');
        box.parentNode.append(ring);
        const run = animate(ring, [{ transform: 'scale(.7)', opacity: .9 }, { transform: 'scale(1.75)', opacity: 0 }], 380);
        if (run) run.onfinish = () => ring.remove(); else ring.remove();
    });

    // Numbers roll in the direction they moved.
    const rolling = '.settings-stepper-value, #winner-split-display, .viewer-avg-value, #win-odds-total';
    const lastText = new WeakMap();
    const roll = new MutationObserver(list => new Set(list.map(m => m.target)).forEach(el => {
        const before = lastText.get(el), now = el.textContent;
        lastText.set(el, now);
        if (before === undefined || before === now || !el.offsetParent) return;
        const a = parseFloat(before.replace(',', '.')), b = parseFloat(now.replace(',', '.'));
        const boxed = el.matches('.settings-stepper-value, #winner-split-display');
        const by = (b < a ? -1 : 1) * (boxed ? 9 : 22);
        animate(el, [{ transform: `translateY(${by}px)`, opacity: .1 }, { transform: 'none', opacity: 1 }], boxed ? 170 : 240, 'cubic-bezier(.2,.9,.3,1.2)');
    }));
    document.querySelectorAll(rolling).forEach(el => {
        lastText.set(el, el.textContent);
        roll.observe(el, { childList: true });
    });

    // Changing what a chart shows
    const bars = root => root.querySelectorAll('.freq-bar-fill').forEach((bar, i) => {
        if (i < 40) animate(bar, [{ transform: 'scaleX(0)' }, { transform: 'none' }], 240 + i * 9, 'cubic-bezier(.2,.8,.3,1)');
    });
    [$('stats-content'), $('frequency-display-wrap')].forEach(root =>
        new MutationObserver(() => bars(root)).observe(root, { childList: true }));
    ['graph-mode-rekker', 'graph-mode-blokker'].forEach((id, i) => $(id).addEventListener('click', () =>
        animate($('avg-graph-canvas'), [{ transform: `translateX(${i ? 40 : -40}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], 240, 'cubic-bezier(.2,.8,.25,1)')));

    // Another number chosen in fun facts: its ball and facts come in.
    let shownNumber = '';
    new MutationObserver(() => {
        const n = $('funfact-editor-num').textContent;
        if (n === shownNumber) return;
        shownNumber = n;
        animate($('funfact-editor-num'), [{ transform: 'translateX(-34px) rotate(-200deg)' }, { transform: 'none' }], 340, 'cubic-bezier(.25,1.2,.5,1)');
        animate($('funfact-list'), [{ transform: 'translateX(-18px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 240);
    }).observe($('funfact-editor-num'), { childList: true });
})();
