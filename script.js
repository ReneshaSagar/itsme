import * as THREE from 'three';
import { mountBerylCap } from './beryl-cap.js?v=mob4';
import { mountSwitchExplode } from './switch-explode.js';
import { mountWhirlCarousel } from './whirl-carousel.js';
import { mountCertCoverflow } from './cert-coverflow.js?v=mob7';
import { mountMoodSpire } from './mood-spire.js?v=mob8';
import { openExtensionAnalyticsModal } from './extension-analytics.js?v=mob9';

document.addEventListener('DOMContentLoaded', () => {
    const body = document.body;

    // --- 0. Glossy Green Pill Theme Toggle ---
    const toggleBtn = document.getElementById('theme-toggle');
    function syncToggleUI(isLight) {
        if (!toggleBtn) return;
        toggleBtn.setAttribute('aria-checked', String(!isLight));
        const label = toggleBtn.querySelector('.toggle-label');
        if (label) label.textContent = isLight ? 'LIGHT' : 'DARK';
    }
    function setTheme(theme) {
        const isLight = theme === 'light';
        body.classList.toggle('light-mode', isLight);
        localStorage.setItem('theme', isLight ? 'light' : 'dark');
        syncToggleUI(isLight);
    }
    setTheme(localStorage.getItem('theme') || 'dark');
    toggleBtn?.addEventListener('click', () => {
        setTheme(body.classList.contains('light-mode') ? 'dark' : 'light');
    });

    // --- 0b. Mobile Hamburger Menu Toggle (no effect on desktop > 900px) ---
    const mobileMenuBtn = document.getElementById('mobile-menu-btn');
    const navLinks = document.querySelector('.nav-links');
    if (mobileMenuBtn && navLinks) {
        mobileMenuBtn.addEventListener('click', () => {
            const open = navLinks.classList.toggle('is-open');
            mobileMenuBtn.setAttribute('aria-expanded', String(open));
            mobileMenuBtn.innerHTML = open ? '<i class="fas fa-times"></i>' : '<i class="fas fa-bars"></i>';
        });
        navLinks.querySelectorAll('a').forEach((a) => {
            a.addEventListener('click', () => {
                navLinks.classList.remove('is-open');
                mobileMenuBtn.setAttribute('aria-expanded', 'false');
                mobileMenuBtn.innerHTML = '<i class="fas fa-bars"></i>';
            });
        });
    }

    // --- 1. Hero Animated Circuitry Background (replaces square grid) ---
    const circuitCanvas = document.getElementById('hero-circuit-canvas');
    if (circuitCanvas) {
        const ctx = circuitCanvas.getContext('2d');
        let cw = 0;
        let ch = 0;
        let traces = [];
        let pulses = [];

        function buildCircuit() {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            cw = circuitCanvas.clientWidth || window.innerWidth;
            ch = circuitCanvas.clientHeight || window.innerHeight;
            circuitCanvas.width = cw * dpr;
            circuitCanvas.height = ch * dpr;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            traces = [];
            pulses = [];
            const step = 48;
            const count = Math.max(18, Math.floor((cw * ch) / 42000));
            for (let i = 0; i < count; i++) {
                let x = Math.floor((Math.random() * cw) / step) * step;
                let y = Math.floor((Math.random() * ch) / step) * step;
                const pts = [{ x, y }];
                const segs = 3 + Math.floor(Math.random() * 4);
                let horiz = Math.random() > 0.5;
                for (let s = 0; s < segs; s++) {
                    const len = (1 + Math.floor(Math.random() * 4)) * step;
                    const dir = Math.random() > 0.5 ? 1 : -1;
                    if (horiz) x += dir * len;
                    else y += dir * len;
                    pts.push({ x, y });
                    horiz = !horiz;
                }
                let total = 0;
                const segLens = [];
                for (let k = 0; k < pts.length - 1; k++) {
                    const d = Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].y - pts[k].y);
                    segLens.push(d);
                    total += d;
                }
                if (total > 0) {
                    traces.push({ pts, segLens, total });
                    pulses.push({
                        traceIdx: traces.length - 1,
                        dist: Math.random() * total,
                        speed: 38 + Math.random() * 48,
                    });
                }
            }
        }

        function pointAt(trace, dist) {
            let acc = 0;
            for (let k = 0; k < trace.segLens.length; k++) {
                const l = trace.segLens[k];
                if (acc + l >= dist || k === trace.segLens.length - 1) {
                    const t = l > 0 ? Math.min(1, Math.max(0, (dist - acc) / l)) : 0;
                    const a = trace.pts[k];
                    const b = trace.pts[k + 1];
                    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
                }
                acc += l;
            }
            return trace.pts[0];
        }

        buildCircuit();
        window.addEventListener('resize', buildCircuit);

        let lastT = performance.now();
        function drawCircuit(now) {
            const dt = Math.min(0.05, (now - lastT) / 1000);
            lastT = now;
            const isLight = body.classList.contains('light-mode');
            ctx.clearRect(0, 0, cw, ch);

            ctx.lineWidth = 1;
            ctx.strokeStyle = isLight ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.09)';
            ctx.fillStyle = isLight ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.14)';

            for (const tr of traces) {
                ctx.beginPath();
                tr.pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
                ctx.stroke();
                const start = tr.pts[0];
                const end = tr.pts[tr.pts.length - 1];
                ctx.beginPath();
                ctx.arc(start.x, start.y, 2.2, 0, Math.PI * 2);
                ctx.arc(end.x, end.y, 2.2, 0, Math.PI * 2);
                ctx.fill();
            }

            // Soft travelling green-white signal nodes along the traces
            for (const p of pulses) {
                const tr = traces[p.traceIdx];
                p.dist = (p.dist + p.speed * dt) % tr.total;
                const pos = pointAt(tr, p.dist);
                const g = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, 9);
                g.addColorStop(0, isLight ? 'rgba(21,128,61,0.55)' : 'rgba(29,185,84,0.75)');
                g.addColorStop(1, 'rgba(29,185,84,0)');
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.arc(pos.x, pos.y, 9, 0, Math.PI * 2);
                ctx.fill();
            }
            requestAnimationFrame(drawCircuit);
        }
        requestAnimationFrame(drawCircuit);
    }

    // --- 2. Floating BerylCap + Hero-Only Click-to-Explode 360° Mechanical Switch ---
    const berylEl = document.getElementById('beryl-cap-floating');
    const heroKeyAnchor = document.getElementById('hero-key-anchor');
    const heroSwitchStage = document.getElementById('hero-switch-stage');
    const portalSection = document.getElementById('skills');

    let beryl = null;
    if (berylEl) {
        beryl = mountBerylCap(berylEl, {
            legend: 'esc.',
            size: 270,
            dispersion: 50,
            speed: 50,
        });
    }

    let heroExploded = false;
    let switchCtrl = null;
    if (heroSwitchStage) {
        switchCtrl = mountSwitchExplode(heroSwitchStage, {
            onAssembled() {
                heroExploded = false;
                if (berylEl) berylEl.style.visibility = 'visible';
            },
        });
    }

    // Clicking the esc. key in the Hero ONLY opens the 360° rotatable exploded mechanical switch (zero text labels)
    let berylDownX = 0;
    let berylDownY = 0;
    berylEl?.addEventListener('pointerdown', (e) => {
        berylDownX = e.clientX;
        berylDownY = e.clientY;
    });
    berylEl?.addEventListener('pointerup', (e) => {
        if (window.scrollY > 80) return;
        if (Math.hypot(e.clientX - berylDownX, e.clientY - berylDownY) < 8 && switchCtrl) {
            heroExploded = true;
            berylEl.style.visibility = 'hidden';
            switchCtrl.resetPose();
            switchCtrl.setExploded(true);
        }
    });

    // --- 3. Spotify / GitHub Green 3D Particle Sphere ---
    const container = document.getElementById('sphere-container');
    if (container) {
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setSize(window.innerWidth, window.innerHeight);
        container.appendChild(renderer.domElement);

        window.addEventListener('resize', () => {
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(window.innerWidth, window.innerHeight);
        });

        const counts = 6000;
        const positions = new Float32Array(counts * 3);
        const originalPositions = new Float32Array(counts * 3);
        const radius = 3;

        for (let i = 0; i < counts * 3; i += 3) {
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(Math.random() * 2 - 1);
            const x = radius * Math.sin(phi) * Math.cos(theta);
            const y = radius * Math.sin(phi) * Math.sin(theta);
            const z = radius * Math.cos(phi);
            positions[i] = originalPositions[i] = x;
            positions[i + 1] = originalPositions[i + 1] = y;
            positions[i + 2] = originalPositions[i + 2] = z;
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const mat = new THREE.PointsMaterial({
            color: 0x1db954,
            size: 0.04,
            transparent: true,
            opacity: 0.78,
            blending: THREE.AdditiveBlending,
        });
        const sphereMesh = new THREE.Points(geo, mat);
        scene.add(sphereMesh);
        camera.position.z = 7;

        const mouse = new THREE.Vector2(999, 999);
        window.addEventListener('mousemove', (e) => {
            mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
            mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        });

        function animateSphere() {
            requestAnimationFrame(animateSphere);
            sphereMesh.rotation.y += 0.002;
            const posAttr = geo.attributes.position.array;
            for (let i = 0; i < counts; i++) {
                const i3 = i * 3;
                const dx = mouse.x * 8 - posAttr[i3];
                const dy = mouse.y * 8 - posAttr[i3 + 1];
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < 1.5) {
                    const angle = Math.atan2(dy, dx);
                    posAttr[i3] -= Math.cos(angle) * 0.3;
                    posAttr[i3 + 1] -= Math.sin(angle) * 0.3;
                } else {
                    posAttr[i3] += (originalPositions[i3] - posAttr[i3]) * 0.05;
                    posAttr[i3 + 1] += (originalPositions[i3 + 1] - posAttr[i3 + 1]) * 0.05;
                    posAttr[i3 + 2] += (originalPositions[i3 + 2] - posAttr[i3 + 2]) * 0.05;
                }
            }
            geo.attributes.position.needsUpdate = true;
            renderer.render(scene, camera);
        }
        animateSphere();
    }

    // --- 4. Non-Overlapping Outer-Margin Scroll Flow for esc. Keycap ---
    if (berylEl && heroKeyAnchor) {
        const dockIds = ['about', 'projects', 'research', 'experience', 'featured', 'social-cultural', 'certifications'];
        const dockSides = ['left', 'right', 'left', 'right', 'left', 'right', 'left'];
        const contactDock = document.getElementById('contact-esc-dock');
        const smoothstep = (t) => t * t * (3 - 2 * t);
        const lerp = (a, b, t) => a + (b - a) * t;
        const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

        const cur = { x: 0, y: 0, scale: 1, yaw: 0, nod: 0, opacity: 1 };
        let initialized = false;

        function computeTarget() {
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const elW = berylEl.offsetWidth || 320;
            const elH = berylEl.offsetHeight || 300;
            const sy = window.scrollY;

            // Auto-assemble immediately when user scrolls away from hero (generous margin on mobile so users can inspect layers)
            const collapseThreshold = vw <= 800 ? 280 : 80;
            if (heroExploded && sy > collapseThreshold && switchCtrl) {
                heroExploded = false;
                switchCtrl.setExploded(false, true);
                berylEl.style.visibility = 'visible';
            }

            const anchorRect = heroKeyAnchor.getBoundingClientRect();
            const heroX = anchorRect.left + anchorRect.width / 2 - elW / 2;
            const heroY = anchorRect.top + anchorRect.height / 2 - elH / 2;

            // Measure clean outer margin beside .section (max-width: 1080px) so the keycap NEVER overlaps cards/text
            const contentWidth = Math.min(vw - 64, 1080);
            const sideGutter = (vw - contentWidth) / 2;

            if (vw < 1260 || sideGutter < 110) {
                // On narrower screens, keep keycap cleanly centered in hero and fade out on scroll to avoid overlapping content
                const fade = clamp(1 - sy / Math.max(220, vh * 0.36), 0, 1);
                return {
                    x: heroX,
                    y: heroY,
                    scale: 1,
                    yaw: 0,
                    nod: 0,
                    opacity: heroExploded ? 0 : fade,
                    interactive: sy <= 80 && !heroExploded,
                };
            }

            const dockScale = clamp((sideGutter - 24) / (elW * 0.85), 0.34, 0.44);
            const leftCenterX = sideGutter * 0.5 - elW / 2;
            const rightCenterX = vw - sideGutter * 0.5 - elW / 2;
            const heroEndScroll = Math.max(300, heroKeyAnchor.offsetTop + heroKeyAnchor.offsetHeight - vh * 0.5);

            const anchors = [{ scroll: 0, x: heroX, y: heroY, scale: 1.0, yaw: 0, nod: 0 }];
            dockIds.forEach((id, i) => {
                const sec = document.getElementById(id);
                if (!sec) return;
                const side = dockSides[i];
                const scPos = Math.max(heroEndScroll + 140 * i, sec.offsetTop - vh * 0.25);
                anchors.push({
                    scroll: scPos,
                    x: side === 'left' ? leftCenterX : rightCenterX,
                    y: vh * 0.54 - elH / 2,
                    scale: dockScale,
                    yaw: side === 'left' ? 24 : -24,
                    nod: -3,
                });
            });

            // Dock cleanly at bottom-right below the Contact Postcard (never overlapping postcard or sphere)
            const contactSec = document.getElementById('contact');
            if (contactSec && contactDock) {
                const dRect = contactDock.getBoundingClientRect();
                const dScale = clamp(Math.min(dRect.width, dRect.height) / (elW * 0.82), 0.34, 0.46);
                anchors.push({
                    scroll: Math.max(anchors[anchors.length - 1].scroll + 180, contactSec.offsetTop - vh * 0.25),
                    x: dRect.left + dRect.width / 2 - elW / 2,
                    y: dRect.top + dRect.height / 2 - elH / 2,
                    scale: dScale,
                    yaw: -18,
                    nod: -4,
                });
            }

            for (let i = 1; i < anchors.length; i++) {
                if (anchors[i].scroll <= anchors[i - 1].scroll + 40) {
                    anchors[i].scroll = anchors[i - 1].scroll + 140;
                }
            }

            let target = anchors[0];
            if (sy <= anchors[0].scroll) {
                target = anchors[0];
            } else if (sy >= anchors[anchors.length - 1].scroll) {
                target = anchors[anchors.length - 1];
            } else {
                for (let i = 0; i < anchors.length - 1; i++) {
                    const a = anchors[i];
                    const b = anchors[i + 1];
                    if (sy >= a.scroll && sy <= b.scroll) {
                        const rawT = (sy - a.scroll) / Math.max(1, b.scroll - a.scroll);
                        const t = smoothstep(rawT);
                        const arc = Math.sin(rawT * Math.PI);
                        target = {
                            x: lerp(a.x, b.x, t),
                            y: lerp(a.y, b.y, t) - 36 * arc,
                            scale: Math.max(0.28, lerp(a.scale, b.scale, t) - 0.08 * arc),
                            yaw: lerp(a.yaw, b.yaw, t),
                            nod: lerp(a.nod, b.nod, t) + 6 * arc,
                        };
                        break;
                    }
                }
            }

            let opacity = 1;
            const locSec = document.getElementById('location') || portalSection;
            if (locSec) {
                const lRect = locSec.getBoundingClientRect();
                opacity = clamp((lRect.top - vh * 0.2) / (vh * 0.45), 0, 1);
            }

            return {
                ...target,
                opacity: heroExploded ? 0 : opacity,
                interactive: sy <= 80 && !heroExploded,
            };
        }

        function tickKeycap() {
            const tgt = computeTarget();
            if (!initialized) {
                initialized = true;
                Object.assign(cur, tgt);
            } else {
                const k = 0.13;
                cur.x += (tgt.x - cur.x) * k;
                cur.y += (tgt.y - cur.y) * k;
                cur.scale += (tgt.scale - cur.scale) * k;
                cur.yaw += (tgt.yaw - cur.yaw) * k;
                cur.nod += (tgt.nod - cur.nod) * k;
                cur.opacity += (tgt.opacity - cur.opacity) * 0.18;
            }
            berylEl.style.transform = `translate3d(${cur.x.toFixed(1)}px, ${cur.y.toFixed(1)}px, 0) scale(${cur.scale.toFixed(3)})`;
            berylEl.style.opacity = cur.opacity.toFixed(3);
            berylEl.style.pointerEvents = tgt.interactive && cur.opacity > 0.2 ? 'auto' : 'none';
            beryl?.setScrollPose({ yawOffset: cur.yaw, nodOffset: cur.nod });
            requestAnimationFrame(tickKeycap);
        }
        requestAnimationFrame(tickKeycap);
    }

    // --- 5. Modal Helper (used by Projects Whirl, Featured, Experience, Certificates & Motherson PDFs) ---
    const modal = document.getElementById('certModal');
    const modalBody = document.querySelector('.modal-body');

    function openDetailModal({ imageSrc = '', title = '', subtitle = '', descHTML = '', techHTML = '', buttonsHTML = '' }) {
        if (!modal || !modalBody) return;
        modalBody.innerHTML = `
            ${imageSrc ? `<img src="${imageSrc}" alt="${title}" class="modal-hero-img" />` : ''}
            <h3 class="detail-modal-title">${title}</h3>
            ${subtitle ? `<p class="detail-modal-subtitle">${subtitle}</p>` : ''}
            <div class="detail-modal-desc">${descHTML}</div>
            ${techHTML ? `<div class="project-tech">${techHTML}</div>` : ''}
            ${buttonsHTML ? `<div class="modal-btn-row">${buttonsHTML}</div>` : ''}
        `;
        modal.style.display = 'block';
    }

    function extractCardData(card, imageSrc = '', tagLabel = '') {
        const h3 = card.querySelector('h3');
        const title = h3 ? h3.textContent.trim() : '';
        const subEl = card.querySelector('.project-subtitle');
        const subtitle = subEl ? subEl.textContent.trim() : '';
        const bodyEl = card.querySelector('.project-card-body') || card;
        const paras = Array.from(bodyEl.querySelectorAll('p')).filter((p) => !p.classList.contains('project-subtitle'));
        const extraBoxes = Array.from(bodyEl.querySelectorAll('.analytics-pill-box'));
        const descHTML = [...paras, ...extraBoxes].map((el) => el.outerHTML).join('');
        const techEl = card.querySelector('.project-tech');
        const tags = techEl ? Array.from(techEl.querySelectorAll('span')).map((s) => s.textContent.trim()) : [];
        const techHTML = techEl ? techEl.innerHTML : '';
        const btnWrap = card.querySelector('.btn-group-bottom');
        let buttonsHTML = '';
        if (btnWrap) {
            buttonsHTML = btnWrap.innerHTML;
        } else {
            const directBtns = Array.from(card.querySelectorAll(':scope > a.btn-project'));
            buttonsHTML = directBtns.map((a) => a.outerHTML).join('');
        }
        return { title, subtitle, descHTML, tags, techHTML, buttonsHTML, imageSrc, tagLabel };
    }

    // --- 6. Projects WebGL2 WhirlCarousel + "Explore Projects in a Row" Toggle ---
    const projectGrid = document.getElementById('project-grid');
    const whirlWrap = document.getElementById('projects-whirl-wrap');
    const whirlStage = document.getElementById('projects-whirl-stage');
    const toggleProjectsBtn = document.getElementById('toggle-projects-view');

    if (projectGrid && whirlStage) {
        const projectItems = Array.from(projectGrid.querySelectorAll('.project-card')).map((card) => extractCardData(card));
        mountWhirlCarousel(whirlStage, {
            projects: projectItems,
            onSelectProject: (proj) => openDetailModal(proj),
        });
    }

    let showingRow = false;
    toggleProjectsBtn?.addEventListener('click', () => {
        showingRow = !showingRow;
        if (whirlWrap) whirlWrap.style.display = showingRow ? 'none' : 'block';
        if (projectGrid) projectGrid.style.display = showingRow ? 'grid' : 'none';
        toggleProjectsBtn.innerHTML = showingRow
            ? '<i class="fas fa-sync-alt"></i> Back to 3D Whirl View'
            : '<i class="fas fa-th-large"></i> Explore Projects in a Row';
    });

    // --- 7. Continuous L->R Photo-Card Carousels (Featured Achievements & Experience) ---
    function initShowcaseCarousel({ dataContainerId, trackId, viewportId, prevId, nextId, images, tags, speedPxPerSec = 42 }) {
        const dataWrap = document.getElementById(dataContainerId);
        const track = document.getElementById(trackId);
        const viewport = document.getElementById(viewportId);
        const prevBtn = document.getElementById(prevId);
        const nextBtn = document.getElementById(nextId);
        if (!dataWrap || !track || !viewport) return;

        const sourceCards = Array.from(dataWrap.querySelectorAll('.card'));
        const items = sourceCards.map((card, i) =>
            extractCardData(card, images[i % images.length] || '', tags[i % tags.length] || '')
        );
        if (items.length === 0) return;

        // Render duplicated set for seamless infinite scrolling
        const buildCard = (item) => {
            const el = document.createElement('article');
            el.className = 'showcase-card';
            el.innerHTML = `
                <div class="showcase-card-img-wrap">
                    <img src="${item.imageSrc}" alt="${item.title}" loading="lazy" />
                </div>
                <div class="showcase-card-body">
                    <span class="showcase-card-tag">${item.tagLabel}</span>
                    <h3 class="showcase-card-title">${item.title}</h3>
                    <div class="showcase-card-meta">Click to view full details →</div>
                </div>
            `;
            el.addEventListener('click', () => openDetailModal(item));
            return el;
        };

        items.forEach((it) => track.appendChild(buildCard(it)));
        items.forEach((it) => track.appendChild(buildCard(it)));

        let offset = 0;
        let paused = false;
        const stepWidth = 318; // 300px card + 18px gap

        viewport.addEventListener('mouseenter', () => { paused = true; });
        viewport.addEventListener('mouseleave', () => { paused = false; });

        const halfWidth = () => track.scrollWidth / 2;
        const wrapOffset = () => {
            const hw = halfWidth();
            if (hw <= 0) return;
            while (offset >= hw) offset -= hw;
            while (offset < 0) offset += hw;
        };

        prevBtn?.addEventListener('click', () => {
            offset -= stepWidth;
            wrapOffset();
        });
        nextBtn?.addEventListener('click', () => {
            offset += stepWidth;
            wrapOffset();
        });

        let lastT = performance.now();
        function loop(now) {
            const dt = Math.min(0.05, (now - lastT) / 1000);
            lastT = now;
            if (!paused && !document.hidden) {
                offset += speedPxPerSec * dt;
                wrapOffset();
            }
            track.style.transform = `translate3d(${(-offset).toFixed(1)}px, 0, 0)`;
            requestAnimationFrame(loop);
        }
        requestAnimationFrame(loop);
    }

    initShowcaseCarousel({
        dataContainerId: 'featured-data-cards',
        trackId: 'featured-track',
        viewportId: 'featured-viewport',
        prevId: 'featured-prev',
        nextId: 'featured-next',
        images: [
            'https://i.ytimg.com/vi/ijpb1Tmlj2w/hqdefault.jpg',
            'featured_iitb.jpg',
            'featured_jai2026.jpg',
            'cert_india_innovates.jpg',
            'cert_hack4delhi.png',
            'cert_gdg_hackfest25.png',
            'featured_google_mentor.jpg',
        ],
        tags: ['1st Runner-Up', 'IIT Bombay', 'Summit Site', 'National Finalist', 'Top 75', 'Finalist', 'Mentor'],
        speedPxPerSec: 38,
    });

    initShowcaseCarousel({
        dataContainerId: 'exp-data-cards',
        trackId: 'exp-track',
        viewportId: 'exp-viewport',
        prevId: 'exp-prev',
        nextId: 'exp-next',
        images: [
            'featured_jai2026.jpg',
            'cert_innovate3_final.png',
            'cert_gdg_hackfest25.png',
            'cert_hackfest2_participation.png',
            'cert_internshala_face.png',
        ],
        tags: ['Technical Wing', 'Leadership', '2 Years', 'Community', 'Ambassador'],
        speedPxPerSec: 34,
    });

    // --- 8. Praful-Style Bottom Skills Universe Portal (Green, White & Black) ---
    const portalSticky = document.getElementById('skills-portal-sticky');
    const portalZoom = document.getElementById('skills-portal-zoom-layer');
    const portalArtwork = document.getElementById('skills-orbital-artwork');
    const portalInnerOrb = document.getElementById('portal-inner-orb');
    const portalContent = document.getElementById('skills-portal-content');
    const portalCue = document.getElementById('skills-scroll-indicator');

    if (portalSticky && portalArtwork && portalInnerOrb) {
        portalSticky.addEventListener('pointermove', (e) => {
            const rect = portalSticky.getBoundingClientRect();
            const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
            const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
            portalArtwork.style.transform = `translate3d(${(nx * 54).toFixed(1)}px, ${(ny * 38).toFixed(1)}px, 0)`;
            portalInnerOrb.style.transform = `translate3d(${(nx * -34).toFixed(1)}px, ${(ny * -24).toFixed(1)}px, 0)`;
        });
        portalSticky.addEventListener('pointerleave', () => {
            portalArtwork.style.transform = 'translate3d(0, 0, 0)';
            portalInnerOrb.style.transform = 'translate3d(0, 0, 0)';
        });
    }

    let lastScrollY = window.scrollY;
    let portalNavigating = false;
    function updatePortalAndSphere() {
        const sy = window.scrollY;
        const delta = sy - lastScrollY;
        lastScrollY = sy;

        sy > 400 ? body.classList.add('scrolled') : body.classList.remove('scrolled');

        if (portalSection && portalZoom && portalContent) {
            const vh = window.innerHeight;
            const top = portalSection.offsetTop;
            const span = Math.max(1, portalSection.offsetHeight - vh);
            const p = Math.min(1, Math.max(0, (sy - top) / span));

            const textFade = Math.max(0, 1 - p / 0.55);
            portalContent.style.opacity = textFade.toFixed(3);
            portalContent.style.transform = `translate3d(0, ${(-p * 52).toFixed(1)}px, 0)`;
            if (portalCue) {
                portalCue.style.opacity = Math.max(0, 1 - p / 0.4).toFixed(3);
            }

            const zoomScale = 1 + p * p * 3.4;
            const zoomFade = p > 0.85 ? Math.max(0, 1 - (p - 0.85) / 0.15) : 1;
            portalZoom.style.transform = `scale(${zoomScale.toFixed(3)})`;
            portalZoom.style.opacity = zoomFade.toFixed(3);

            if (window.innerWidth > 768 && !portalNavigating && delta > 0 && p >= 0.94) {
                portalNavigating = true;
                window.location.href = 'skills.html';
            }
        }
    }
    window.addEventListener('scroll', updatePortalAndSphere, { passive: true });
    updatePortalAndSphere();

    // --- 9. Scroll Reveal Observer ---
    const sections = document.querySelectorAll('.section');
    const observer = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.style.opacity = '1';
                    entry.target.style.transform = 'translateY(0)';
                }
            });
        },
        { threshold: 0.08 }
    );
    sections.forEach((s) => observer.observe(s));

    // --- 10. Delegated Certificate / Analytics / Motherson PDF Modal Handler ---
    const certs = {
        cert1: 'foundations-of-cybersecurity.pdf',
        cert2: 'manage-security-risks.pdf',
        cert_hack4delhi: 'cert_hack4delhi.png',
        cert_internshala_appreciation: 'cert_internshala_appreciation.png',
        cert_hacknagpur: 'cert_hacknagpur.png',
        cert_cdac: 'cert_cdac.png',
        cert_innovate3: 'cert_innovate3_final.png',
        cert_gdg_hackfest25: 'cert_gdg_hackfest25.png',
        cert_internshala_webinar2: 'cert_internshala_webinar2.png',
        cert_internshala_webinar1: 'cert_internshala_webinar1.png',
        cert_india_innovates: 'cert_india_innovates.jpg',
        cert_hackfest2_participation: 'cert_hackfest2_participation.png',
        cert_internshala_face: 'cert_internshala_face.png',
        analytics_yt: 'analytics_yt_super_mode.png',
        analytics_tomato: 'analytics_tomato_smasher.png',
        motherson_lor: 'motherson_lor.pdf',
        motherson_cert: 'motherson_certificate.pdf',
    };

    document.addEventListener('click', (e) => {
        const link = e.target.closest('.card-link');
        if (!link) return;
        const targetKey = link.getAttribute('data-cert-target');
        const url = certs[targetKey];
        if (url && modal && modalBody) {
            e.preventDefault();
            if (targetKey === 'analytics_yt' || targetKey === 'analytics_tomato') {
                openExtensionAnalyticsModal(targetKey, modal, modalBody, url);
                return;
            }
            if (url.toLowerCase().endsWith('.pdf')) {
                modalBody.innerHTML = `<embed src="${url}" type="application/pdf" width="100%" height="620px" />`;
            } else {
                modalBody.innerHTML = `<img src="${url}" style="width:100%; max-height:600px; object-fit:contain; display:block; margin:0 auto;" alt="Certificate Screenshot" />`;
            }
            modal.style.display = 'block';
        }
    });

    const closeBtn = document.querySelector('.close-btn');
    if (closeBtn && modal && modalBody) {
        closeBtn.onclick = () => {
            modal.style.display = 'none';
            modalBody.innerHTML = '';
        };
    }
    window.onclick = (e) => {
        if (e.target === modal && modal && modalBody) {
            modal.style.display = 'none';
            modalBody.innerHTML = '';
        }
    };

    // --- 11. Active Green Navigation Tab Tracking (Click + Scroll Spy, excludes Resume) ---
    const sectionNavLinks = Array.from(document.querySelectorAll('.nav-links a[href^="#"]'))
        .filter((a) => !a.classList.contains('nav-resume-link'));

    function setActiveNav(id) {
        sectionNavLinks.forEach((a) => {
            a.classList.toggle('nav-active', a.getAttribute('href') === `#${id}`);
        });
    }

    sectionNavLinks.forEach((a) => {
        a.addEventListener('click', () => {
            const href = a.getAttribute('href') || '';
            if (href.startsWith('#')) setActiveNav(href.slice(1));
        });
    });

    const spyIds = sectionNavLinks
        .map((a) => (a.getAttribute('href') || '').slice(1))
        .filter((id) => !!document.getElementById(id));

    function updateNavSpy() {
        const sy = window.scrollY;
        if (sy < 180) {
            sectionNavLinks.forEach((a) => a.classList.remove('nav-active'));
            return;
        }
        const marker = sy + Math.min(220, window.innerHeight * 0.28);
        let activeId = spyIds[0];
        for (const id of spyIds) {
            const el = document.getElementById(id);
            if (el && el.offsetTop <= marker) activeId = id;
        }
        if (activeId) setActiveNav(activeId);
    }
    window.addEventListener('scroll', updateNavSpy, { passive: true });
    updateNavSpy();

    // --- 12. Green Back-to-Top Button ---
    const backToTopBtn = document.getElementById('back-to-top-btn');
    if (backToTopBtn) {
        const toggleTopBtn = () => {
            backToTopBtn.classList.toggle('is-visible', window.scrollY > 320);
        };
        window.addEventListener('scroll', toggleTopBtn, { passive: true });
        toggleTopBtn();
        backToTopBtn.addEventListener('click', () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }

    // --- 13. Certifications ShardCarousel (Puzzle) + Tier Tabs + 3D Flip Modal ---
    const shardStage = document.getElementById('cert-shard-stage');
    const shardPrev = document.getElementById('cert-shard-prev');
    const shardNext = document.getElementById('cert-shard-next');
    const flipModal = document.getElementById('certFlipModal');
    const flipCard = document.getElementById('cert-flip-card');
    const flipClose = document.getElementById('cert-flip-close');
    const flipFrontBadge = document.getElementById('cert-flip-front-badge');
    const flipFrontTitle = document.getElementById('cert-flip-front-title');
    const flipBackBadge = document.getElementById('cert-flip-back-badge');
    const flipBackTitle = document.getElementById('cert-flip-back-title');
    const flipBackSub = document.getElementById('cert-flip-back-subtitle');
    const flipBackDesc = document.getElementById('cert-flip-back-desc');
    const flipViewBtn = document.getElementById('cert-flip-view-btn');

    const TIER_LABELS = {
        'cert-tier-1': 'Tier 1 · Elite',
        'cert-tier-2': 'Tier 2 · Technical',
        'cert-tier-3': 'Tier 3 · Leadership',
    };

    function parseTierCards(tabId) {
        const wrap = document.getElementById(tabId);
        if (!wrap) return [];
        const tierLabel = TIER_LABELS[tabId] || 'Tier 1';
        return Array.from(wrap.querySelectorAll('.cert-card')).map((el, idx) => {
            const title = el.querySelector('h3')?.textContent.trim() || '';
            const subtitle = el.querySelector('.project-subtitle')?.textContent.trim() || '';
            const body = el.querySelector('.cert-card-body');
            const descHTML = body
                ? Array.from(body.querySelectorAll('p'))
                      .filter((p) => !p.classList.contains('project-subtitle'))
                      .map((p) => p.outerHTML)
                      .join('')
                : '';
            const certTarget = el.getAttribute('data-cert-target') || '';
            const asset = certs[certTarget] || '';
            const thumbUrl = asset && !asset.toLowerCase().endsWith('.pdf') ? asset : '';
            return {
                title,
                subtitle,
                descHTML,
                certTarget,
                thumbUrl,
                tierLabel,
                indexLabel: String(idx + 1).padStart(2, '0'),
            };
        });
    }

    function openFlipModal(card) {
        if (!flipModal || !flipCard || !card) return;
        if (flipFrontBadge) flipFrontBadge.textContent = card.tierLabel;
        if (flipFrontTitle) flipFrontTitle.textContent = card.title;
        if (flipBackBadge) flipBackBadge.textContent = card.tierLabel;
        if (flipBackTitle) flipBackTitle.textContent = card.title;
        if (flipBackSub) flipBackSub.textContent = card.subtitle;
        if (flipBackDesc) flipBackDesc.innerHTML = card.descHTML;
        if (flipViewBtn) {
            flipViewBtn.setAttribute('data-cert-target', card.certTarget || '');
            flipViewBtn.style.display = card.certTarget && certs[card.certTarget] ? 'inline-flex' : 'none';
        }
        flipCard.classList.remove('is-flipped');
        flipModal.classList.add('is-open');
        flipModal.setAttribute('aria-hidden', 'false');
        requestAnimationFrame(() => {
            requestAnimationFrame(() => flipCard.classList.add('is-flipped'));
        });
    }

    function closeFlipModal() {
        if (!flipModal || !flipCard) return;
        flipCard.classList.remove('is-flipped');
        flipModal.setAttribute('aria-hidden', 'true');
        window.setTimeout(() => flipModal.classList.remove('is-open'), 240);
    }

    flipClose?.addEventListener('click', closeFlipModal);
    flipModal?.addEventListener('click', (e) => {
        if (e.target === flipModal) closeFlipModal();
    });
    flipViewBtn?.addEventListener('click', () => {
        closeFlipModal();
    });

    if (shardStage) {
        const coverflowCtrl = mountCertCoverflow(shardStage, {
            cards: parseTierCards('cert-tier-1'),
            autoplay: true,
            delay: 2.6,
            autoplayDirection: 'leftToRight',
            onSelectCenter: (card) => openFlipModal(card),
        });
        shardPrev?.addEventListener('click', () => coverflowCtrl?.step(-1));
        shardNext?.addEventListener('click', () => coverflowCtrl?.step(1));

        document.querySelectorAll('.cert-tab-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.cert-tab-btn').forEach((b) => b.classList.remove('active'));
                btn.classList.add('active');
                const tabId = btn.getAttribute('data-tab');
                if (tabId) coverflowCtrl?.setCards(parseTierCards(tabId));
            });
        });
    }

    // --- 14. Formspree Contact Postcard Submission ---
    const postcardForm = document.getElementById('postcard-form');
    const postcardStatus = document.getElementById('postcard-status');
    if (postcardForm && postcardStatus) {
        postcardForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const submitBtn = postcardForm.querySelector('button[type="submit"]');
            if (submitBtn) submitBtn.disabled = true;
            postcardStatus.classList.remove('is-error');
            postcardStatus.textContent = 'Sending postcard...';
            try {
                const res = await fetch(postcardForm.action, {
                    method: 'POST',
                    body: new FormData(postcardForm),
                    headers: { Accept: 'application/json' },
                });
                if (res.ok) {
                    postcardStatus.textContent = 'Postcard sent! Thank you — I will reply soon.';
                    postcardForm.reset();
                } else {
                    const data = await res.json().catch(() => ({}));
                    postcardStatus.classList.add('is-error');
                    postcardStatus.textContent =
                        data?.errors?.[0]?.message || 'Could not send postcard. Please try emailing directly.';
                }
            } catch (_) {
                postcardStatus.classList.add('is-error');
                postcardStatus.textContent = 'Network error. Please try emailing reneshasagar@gmail.com directly.';
            } finally {
                if (submitBtn) submitBtn.disabled = false;
            }
        });
    }

    // --- 15. Interactive 3D Location MoodSpire (DEL / NCR / GGN / BLR -> Click any key for green smiley) ---
    const moodStage = document.getElementById('mood-spire-stage');
    if (moodStage) {
        mountMoodSpire(moodStage);
    }
});
