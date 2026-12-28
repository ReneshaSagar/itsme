/**
 * CertCoverflow — Smooth 3D Coverflow Gallery for Certifications & Achievements.
 * Vanilla JS ES module adapted from Originkit Smooth3DSlideshow.
 * Features left-to-right autoplay, drag, keyboard/arrow navigation, responsive sizing,
 * and click-on-center callback to trigger the existing 3D flip detail modal.
 */

const PERSPECTIVE = 1600;
const SCALE_STEP = 0.16;
const MAX_VISIBLE = 2;
const DEPTH = 240;
const TILT_DEG = 12;
const SIDE_TILT_DEG = 8;
const GAP = 8;
const DIM = 0.4; // opacity 60 -> 40% dark overlay on inactive cards
const TRANS_DUR = 0.6;
const TRANS_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function mountCertCoverflow(root, options = {}) {
    if (!root) return null;

    const opts = {
        autoplay: options.autoplay !== false,
        delay: typeof options.delay === 'number' ? options.delay : 2.6,
        autoplayDirection: options.autoplayDirection === 'rightToLeft' ? 'rightToLeft' : 'leftToRight',
        onSelectCenter: typeof options.onSelectCenter === 'function' ? options.onSelectCenter : null,
    };

    let cards = Array.isArray(options.cards) ? [...options.cards] : [];
    let active = 0;
    let lockUntil = 0;
    let hovering = false;
    let visible = true;
    let disposed = false;
    let autoTimer = 0;

    let cardWidth = 340;
    let cardHeight = 390;
    let gapPx = GAP * 30;
    let stageScale = 1;

    // Build wrapper DOM
    root.innerHTML = '';
    root.style.perspective = `${PERSPECTIVE}px`;
    root.style.overflow = 'hidden';
    root.style.display = 'flex';
    root.style.alignItems = 'center';
    root.style.justifyContent = 'center';
    root.style.touchAction = 'pan-y';
    root.style.userSelect = 'none';
    root.style.webkitUserSelect = 'none';
    root.style.cursor = 'grab';
    root.setAttribute('tabindex', '0');
    root.setAttribute('role', 'group');
    root.setAttribute('aria-roledescription', 'carousel');
    root.setAttribute('aria-label', 'Certifications 3D coverflow carousel');

    const track = document.createElement('div');
    track.className = 'cf-track';
    track.style.cssText = `position:relative;transform-style:preserve-3d;width:${cardWidth}px;height:${cardHeight}px;`;
    root.appendChild(track);

    let cardEls = [];

    function measure() {
        const w = root.clientWidth || window.innerWidth;
        if (w <= 480) {
            cardWidth = Math.max(220, Math.min(256, Math.round(w * 0.72)));
            cardHeight = 300;
            gapPx = Math.round(cardWidth * 0.56);
            stageScale = 0.85;
        } else if (w <= 768) {
            cardWidth = 286;
            cardHeight = 336;
            gapPx = 175;
            stageScale = 0.92;
        } else {
            cardWidth = 336;
            cardHeight = 392;
            gapPx = GAP * 30;
            stageScale = 1;
        }
        track.style.width = `${cardWidth}px`;
        track.style.height = `${cardHeight}px`;
        layoutCards();
    }

    function buildCardEls() {
        track.innerHTML = '';
        cardEls = cards.map((card, i) => {
            const el = document.createElement('article');
            el.className = 'cf-card';
            el.setAttribute('role', 'button');
            el.setAttribute('tabindex', '0');
            el.setAttribute('aria-label', card.title || `Certificate ${i + 1}`);

            const mediaHTML = card.thumbUrl
                ? `<img src="${escapeHtml(card.thumbUrl)}" alt="${escapeHtml(card.title)}" draggable="false" loading="lazy" />`
                : `<div class="cf-pdf-emblem">
                        <div class="cf-pdf-ring"><span>PDF</span></div>
                        <small>Verified Credential</small>
                   </div>`;

            el.innerHTML = `
                <div class="cf-card-head">
                    <span class="cf-tier-badge">${escapeHtml(card.tierLabel || 'TIER 1')}</span>
                    <span class="cf-card-num">${escapeHtml(card.indexLabel || String(i + 1).padStart(2, '0'))}</span>
                </div>
                <div class="cf-card-media">${mediaHTML}</div>
                <div class="cf-card-body">
                    <h3 class="cf-card-title">${escapeHtml(card.title)}</h3>
                    ${card.subtitle ? `<p class="cf-card-sub">${escapeHtml(card.subtitle)}</p>` : ''}
                </div>
                <div class="cf-card-foot">
                    <span>Click to read full details →</span>
                </div>
                <div class="cf-dim-overlay" aria-hidden="true"></div>
            `;

            el.addEventListener('pointerdown', (e) => {
                // Store card index for tap-vs-drag check on root
                root._cfDownCard = i;
                root._cfDownX = e.clientX;
                root._cfDownY = e.clientY;
            });

            track.appendChild(el);
            return el;
        });
        layoutCards();
    }

    function layoutCards() {
        const n = cardEls.length;
        if (n === 0) return;
        const transitionCss = `transform ${TRANS_DUR}s ${TRANS_EASE}, opacity ${TRANS_DUR}s ${TRANS_EASE}`;

        cardEls.forEach((el, i) => {
            let rel = i - active;
            if (rel > n / 2) rel -= n;
            if (rel < -n / 2) rel += n;

            const ax = Math.abs(rel);
            const isVis = ax <= MAX_VISIBLE;
            const isActive = rel === 0;
            const sc = Math.max(0.4, (1 - ax * SCALE_STEP) * stageScale);
            const tx = rel * gapPx;
            const tz = -ax * DEPTH;
            const ry = -rel * TILT_DEG;
            const rz = rel * SIDE_TILT_DEG;

            el.style.width = `${cardWidth}px`;
            el.style.height = `${cardHeight}px`;
            el.style.transition = transitionCss;
            el.style.transform = `translate(-50%, -50%) translateX(${tx}px) translateZ(${tz}px) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${sc})`;
            el.style.opacity = isVis ? '1' : '0';
            el.style.zIndex = String(100 - ax);
            el.style.pointerEvents = isVis ? 'auto' : 'none';
            el.style.cursor = isActive ? 'pointer' : 'pointer';
            el.setAttribute('aria-hidden', String(!isVis));
            el.classList.toggle('is-active', isActive);

            const dimOverlay = el.querySelector('.cf-dim-overlay');
            if (dimOverlay) {
                dimOverlay.style.transition = `opacity ${TRANS_DUR}s ${TRANS_EASE}`;
                dimOverlay.style.opacity = isActive ? '0' : String(DIM);
            }
        });
    }

    function step(dir = 1, force = false) {
        const n = cards.length;
        if (n < 2) return;
        const now = performance.now();
        if (!force && now < lockUntil) return;
        lockUntil = now + Math.max(80, TRANS_DUR * 750);
        active = (((active + dir) % n) + n) % n;
        layoutCards();
        scheduleAuto();
    }

    function scheduleAuto() {
        window.clearInterval(autoTimer);
        if (disposed || !opts.autoplay || cards.length < 2) return;
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
        const ms = Math.max(1200, opts.delay * 1000);
        const dir = opts.autoplayDirection === 'leftToRight' ? -1 : 1;
        autoTimer = window.setInterval(() => {
            if (disposed || hovering || dragging || document.hidden || !visible) return;
            step(dir, true);
        }, ms);
    }

    // Pointer drag + tap handling
    let dragging = false;
    let dragStartX = 0;

    const onDown = (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        dragging = true;
        dragStartX = e.clientX;
        root.style.cursor = 'grabbing';
        if (typeof root._cfDownX !== 'number') {
            root._cfDownX = e.clientX;
            root._cfDownY = e.clientY;
        }
    };

    const onUp = (e) => {
        if (!dragging) return;
        dragging = false;
        root.style.cursor = 'grab';
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - (root._cfDownY ?? e.clientY);
        const clickedCard = root._cfDownCard;
        root._cfDownCard = undefined;

        if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
            // Dragged horizontally
            step(dx < 0 ? 1 : -1, true);
            return;
        }

        if (Math.hypot(dx, dy) < 10 && typeof clickedCard === 'number' && cards[clickedCard]) {
            if (clickedCard === active) {
                if (opts.onSelectCenter) opts.onSelectCenter(cards[active]);
            } else {
                active = clickedCard;
                layoutCards();
                scheduleAuto();
            }
        }
    };

    const onEnter = (e) => {
        if (e.pointerType === 'mouse') hovering = true;
    };
    const onLeave = () => {
        hovering = false;
        if (dragging) {
            dragging = false;
            root.style.cursor = 'grab';
        }
    };
    const onKeyDown = (e) => {
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            step(1);
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            step(-1);
        } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (cards[active] && opts.onSelectCenter) opts.onSelectCenter(cards[active]);
        }
    };

    root.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    root.addEventListener('pointercancel', onLeave);
    root.addEventListener('pointerenter', onEnter);
    root.addEventListener('pointerleave', onLeave);
    root.addEventListener('keydown', onKeyDown);

    const ro = new ResizeObserver(measure);
    ro.observe(root);
    const io = new IntersectionObserver((entries) => {
        visible = entries[entries.length - 1].isIntersecting;
    });
    io.observe(root);

    buildCardEls();
    measure();
    scheduleAuto();

    return {
        setCards(nextCards) {
            cards = Array.isArray(nextCards) ? [...nextCards] : [];
            active = 0;
            lockUntil = 0;
            buildCardEls();
            measure();
            scheduleAuto();
        },
        step(dir = 1) {
            step(dir, true);
        },
        destroy() {
            disposed = true;
            window.clearInterval(autoTimer);
            ro.disconnect();
            io.disconnect();
            root.removeEventListener('pointerdown', onDown);
            window.removeEventListener('pointerup', onUp);
            root.removeEventListener('pointercancel', onLeave);
            root.removeEventListener('pointerenter', onEnter);
            root.removeEventListener('pointerleave', onLeave);
            root.removeEventListener('keydown', onKeyDown);
            root.innerHTML = '';
        },
    };
}
