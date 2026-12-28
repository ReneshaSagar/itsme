/**
 * ShardCarousel — WebGL2 Voronoi Jagged-Shard Carousel
 * Vanilla JS ES module adapted from the Originkit ShardCarousel engine.
 * Single shared WebGL2 context across all certification tiers.
 */

const REF_W = 728;
const REF_H = 754;
const CARD_W = 296;
const CARD_H = 372;

const TEX_W = 1024;
const TEX_H = 1280;
const LOD_BIAS = '-0.5';
const TILT_CAM = 1400;

const DRAG_OMEGA = 34;
const SNAP_OMEGA = 9.5;
const STEP = 1 / 120;

const CARD_FONT = '"Space Grotesk", "Inter", -apple-system, "Segoe UI", Arial, sans-serif';

const DEFAULT_FX = {
    depth: 0.339,
    depthPower: 1.45,
    pitch: 468,
    pieces: 30,
    jagged: 1,
    seed: 77,
    travel: 52,
    spin: (26 * Math.PI) / 180,
    openCurve: 1.05,
    shutAt: 0.012,
};

function mulberry(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function clipHalf(poly, px, py, nx, ny) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const da = (a[0] - px) * nx + (a[1] - py) * ny;
        const db = (b[0] - px) * nx + (b[1] - py) * ny;
        if (da <= 0) out.push(a);
        if ((da <= 0) !== (db <= 0)) {
            const t = da / (da - db);
            out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
    }
    return out;
}

function buildShards(pieces, jagged, seed) {
    const W = CARD_W;
    const H = CARD_H;
    const NY = Math.max(2, Math.round(Math.sqrt((pieces * H) / W)));
    const NX = Math.max(2, Math.round(pieces / NY));
    const rnd = mulberry(seed);
    const seeds = [];
    for (let j = 0; j < NY; j++) {
        for (let i = 0; i < NX; i++) {
            seeds.push([((i + 0.2 + rnd() * 0.6) / NX) * W, ((j + 0.2 + rnd() * 0.6) / NY) * H]);
        }
    }
    const key = (p) => `${Math.round(p[0] * 16)},${Math.round(p[1] * 16)}`;
    const zig = (a, b) => {
        const ka = key(a);
        const kb = key(b);
        const flip = ka > kb;
        const s = flip ? b : a;
        const e = flip ? a : b;
        const len = Math.hypot(e[0] - s[0], e[1] - s[1]);
        const onRim = (p) => p[0] < 0.01 || p[1] < 0.01 || p[0] > W - 0.01 || p[1] > H - 0.01;
        if (len < 9 || (onRim(s) && onRim(e) && (s[0] === e[0] || s[1] === e[1]))) return [];
        let h = 0;
        const str = ka < kb ? ka + kb : kb + ka;
        for (let ci = 0; ci < str.length; ci++) h = (Math.imul(h, 31) + str.charCodeAt(ci)) | 0;
        const r = mulberry(h);
        const steps = len > 52 ? 4 : len > 26 ? 3 : 2;
        const nx = -(e[1] - s[1]) / len;
        const ny = (e[0] - s[0]) / len;
        const pts = [];
        for (let k = 1; k < steps; k++) {
            const t = (k + (r() - 0.5) * 0.5) / steps;
            const off = (k % 2 ? 1 : -1) * (0.5 + r()) * Math.min(len * 0.15, 7) * jagged;
            pts.push([s[0] + (e[0] - s[0]) * t + nx * off, s[1] + (e[1] - s[1]) * t + ny * off]);
        }
        return flip ? pts.reverse() : pts;
    };
    const rows = [];
    for (let i = 0; i < seeds.length; i++) {
        let cell = [
            [0, 0],
            [W, 0],
            [W, H],
            [0, H],
        ];
        const [sx, sy] = seeds[i];
        for (let j = 0; j < seeds.length; j++) {
            if (i === j) continue;
            const [ox, oy] = seeds[j];
            cell = clipHalf(cell, (sx + ox) / 2, (sy + oy) / 2, ox - sx, oy - sy);
            if (cell.length < 3) break;
        }
        if (cell.length < 3) continue;
        cell = cell.map((p) => [Math.round(p[0] * 16) / 16, Math.round(p[1] * 16) / 16]);
        cell = cell.filter((p, k) => {
            const q = cell[(k + 1) % cell.length];
            return p[0] !== q[0] || p[1] !== q[1];
        });
        if (cell.length < 3) continue;
        const ring = [];
        for (let k = 0; k < cell.length; k++) {
            const a = cell[k];
            const b = cell[(k + 1) % cell.length];
            ring.push(a, ...zig(a, b));
        }
        let cx = 0;
        let cy = 0;
        for (const p of cell) {
            cx += p[0];
            cy += p[1];
        }
        cx /= cell.length;
        cy /= cell.length;
        const ra = rnd();
        const rb = rnd();
        const fx = cx / W - 0.5;
        const fy = cy / H - 0.5;
        for (let k = 0; k < ring.length; k++) {
            const a = ring[k];
            const b = ring[(k + 1) % ring.length];
            const dx = b[0] - a[0];
            const dy = b[1] - a[1];
            const len = Math.hypot(dx, dy) || 1;
            const dist = Math.abs((cx - a[0]) * dy - (cy - a[1]) * dx) / len;
            rows.push(cx / W - 0.5, cy / H - 0.5, fx, fy, ra, rb, dist);
            rows.push(a[0] / W - 0.5, a[1] / H - 0.5, fx, fy, ra, rb, 0);
            rows.push(b[0] / W - 0.5, b[1] / H - 0.5, fx, fy, ra, rb, 0);
        }
    }
    return { data: new Float32Array(rows), count: rows.length / 7 };
}

const VS_HEAD = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uView;
uniform vec2 uCentre;
uniform vec4 uPlace;
uniform vec2 uShift;
vec4 toClip(vec2 p) {
    vec2 q = vec2(uPlace.x * p.x - uPlace.y * p.y, uPlace.y * p.x + uPlace.x * p.y);
    float w = 1.0 - q.y * uPlace.z / ${TILT_CAM.toFixed(1)};
    q.y *= uPlace.w;
    vec2 o = uCentre + uShift;
    return vec4(2.0 * (q.x + o.x * w) / uView.x - w, w - 2.0 * (q.y + o.y * w) / uView.y, 0.0, w);
}
`;

const FS_HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
uniform sampler2DArray uTex;
uniform float uLayer;
uniform vec4 uCrop;
uniform vec2 uSize;
uniform float uRadius;
uniform float uAlpha;
out vec4 outColor;
float rrect(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
vec2 cropUv(vec2 uv) { return uCrop.xy + uv * uCrop.zw; }
float cardCover(vec2 uv) {
    float d = rrect((uv - 0.5) * uSize, uSize * 0.5, uRadius);
    float w = max(length(vec2(dFdx(d), dFdy(d))), 1e-4);
    return clamp(-d / w, 0.0, 1.0);
}
`;

const SHARD_VS = VS_HEAD + `
in vec2 aPos;
in vec2 aCell;
in vec2 aRnd;
in float aEdge;
uniform vec2 uSize;
uniform vec4 uFlat;
out vec2 vUv;
out float vEdge;
out float vOpen;
void main() {
    float amount = uFlat.z;
    float turn = uFlat.w * (aRnd.x - 0.5);
    float c = cos(turn), sn = sin(turn);
    vec2 q = (aPos - aCell) * uSize;
    vec2 cell = aCell * uSize;
    float len = max(length(cell), 1.0);
    vec2 turned = vec2(c * q.x - sn * q.y, sn * q.x + c * q.y) - q;
    vec2 move = cell / len * amount * (0.55 + 0.9 * aRnd.y);
    vec2 p = (aPos * uSize + turned + move) * uFlat.y + vec2(uFlat.x, 0.0);
    vUv = aPos + 0.5;
    vEdge = aEdge;
    vOpen = amount;
    gl_Position = toClip(p);
}
`;

const SHARD_FS = FS_HEAD + `
in vec2 vUv;
in float vEdge;
in float vOpen;
void main() {
    float cover = cardCover(vUv);
    float w = max(length(vec2(dFdx(vEdge), dFdy(vEdge))), 1e-4);
    float edge = clamp(vEdge / w, 0.0, 1.0);
    cover *= mix(1.0, edge, smoothstep(0.0, 1.0, vOpen));
    if (cover <= 0.0) discard;
    vec3 col = texture(uTex, vec3(cropUv(vUv), uLayer), ${LOD_BIAS}).rgb;
    float a = cover * uAlpha;
    outColor = vec4(col * a, a);
}
`;

const SHEET_VS = VS_HEAD + `
in vec2 aP;
uniform vec2 uSize;
uniform vec2 uPose;
out vec2 vUv;
void main() {
    vUv = aP + 0.5;
    gl_Position = toClip(aP * uSize * uPose.y + vec2(uPose.x, 0.0));
}
`;

const SHEET_FS = FS_HEAD + `
in vec2 vUv;
void main() {
    float cover = cardCover(vUv);
    if (cover <= 0.0) discard;
    vec3 col = texture(uTex, vec3(cropUv(vUv), uLayer), ${LOD_BIAS}).rgb;
    float a = cover * uAlpha;
    outColor = vec4(col * a, a);
}
`;

function compileShader(gl, type, src) {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.warn('ShardCarousel shader:', gl.getShaderInfoLog(s));
        gl.deleteShader(s);
        return null;
    }
    return s;
}

function makeProgram(gl, vs, fs, attribs) {
    const v = compileShader(gl, gl.VERTEX_SHADER, vs);
    const f = compileShader(gl, gl.FRAGMENT_SHADER, fs);
    const id = gl.createProgram();
    if (!v || !f || !id) return null;
    gl.attachShader(id, v);
    gl.attachShader(id, f);
    attribs.forEach((a, i) => gl.bindAttribLocation(id, i, a));
    gl.linkProgram(id);
    if (!gl.getProgramParameter(id, gl.LINK_STATUS)) {
        console.warn('ShardCarousel link:', gl.getProgramInfoLog(id));
        return null;
    }
    gl.deleteShader(v);
    gl.deleteShader(f);
    return { id, loc: {}, last: {} };
}

function slot(gl, p, name) {
    let s = p.last[name];
    if (!s) {
        p.loc[name] = gl.getUniformLocation(p.id, name);
        s = p.last[name] = new Float64Array(4).fill(NaN);
    }
    return s;
}

function set1(gl, p, name, a) {
    const s = slot(gl, p, name);
    if (s[0] === a) return;
    s[0] = a;
    gl.uniform1f(p.loc[name], a);
}
function set2(gl, p, name, a, b) {
    const s = slot(gl, p, name);
    if (s[0] === a && s[1] === b) return;
    s[0] = a;
    s[1] = b;
    gl.uniform2f(p.loc[name], a, b);
}
function set4(gl, p, name, a, b, c, d) {
    const s = slot(gl, p, name);
    if (s[0] === a && s[1] === b && s[2] === c && s[3] === d) return;
    s[0] = a;
    s[1] = b;
    s[2] = c;
    s[3] = d;
    gl.uniform4f(p.loc[name], a, b, c, d);
}
function seti(gl, p, name, a) {
    const s = slot(gl, p, name);
    if (s[0] === a) return;
    s[0] = a;
    gl.uniform1i(p.loc[name], a);
}

function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
}

function flatScale(a, depth, power) {
    return a <= 1 ? 1 - depth * Math.pow(a, power) : 1 - depth - 0.1 * (a - 1);
}

function roundBox(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
}

function wrapLines(ctx, text, maxW, maxLines = 3) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (const w of words) {
        const test = cur ? `${cur} ${w}` : w;
        if (ctx.measureText(test).width > maxW && cur) {
            lines.push(cur);
            cur = w;
            if (lines.length === maxLines - 1) break;
        } else {
            cur = test;
        }
    }
    if (cur) lines.push(cur);
    if (words.length > 0 && lines.length === maxLines) {
        const used = lines.join(' ').split(/\s+/).length;
        if (used < words.length) {
            let last = lines[maxLines - 1];
            while (ctx.measureText(last + '…').width > maxW && last.length > 3) {
                last = last.slice(0, -1);
            }
            lines[maxLines - 1] = last.trimEnd() + '…';
        }
    }
    return lines;
}

function paintCertCard(ctx, card, thumbImg) {
    const W = TEX_W;
    const H = TEX_H;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // Deep obsidian card background with subtle emerald top-right glow
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#101211');
    bg.addColorStop(0.55, '#0b0d0c');
    bg.addColorStop(1, '#121915');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W * 0.85, H * 0.08, 10, W * 0.85, H * 0.08, W * 0.72);
    glow.addColorStop(0, 'rgba(29, 185, 84, 0.28)');
    glow.addColorStop(0.55, 'rgba(29, 185, 84, 0.06)');
    glow.addColorStop(1, 'rgba(29, 185, 84, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Subtle diagonal hairline grid sheen
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 2;
    for (let x = -H; x < W + H; x += 96) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + H * 0.35, H);
        ctx.stroke();
    }

    // Crisp outer border inside rounded sheet
    ctx.strokeStyle = 'rgba(29, 185, 84, 0.42)';
    ctx.lineWidth = 6;
    roundBox(ctx, 18, 18, W - 36, H - 36, 36);
    ctx.stroke();

    // Top Tier & Index Badge
    const padX = 72;
    const badgeLabel = String(card.tierLabel || 'TIER 1').toUpperCase();
    ctx.font = `700 32px ${CARD_FONT}`;
    const bw = ctx.measureText(badgeLabel).width + 58;
    ctx.fillStyle = 'rgba(29, 185, 84, 0.16)';
    roundBox(ctx, padX, 68, bw, 62, 31);
    ctx.fill();
    ctx.strokeStyle = 'rgba(29, 185, 84, 0.58)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#4ade80';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(badgeLabel, padX + 29, 100);

    // Top-right card number
    ctx.font = `700 34px ${CARD_FONT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.textAlign = 'right';
    ctx.fillText(card.indexLabel || '01', W - padX, 100);

    // Certificate Thumbnail Window (image cover-fit or clean PDF emblem)
    const imgX = padX;
    const imgY = 166;
    const imgW = W - padX * 2;
    const imgH = 510;
    ctx.save();
    roundBox(ctx, imgX, imgY, imgW, imgH, 28);
    ctx.clip();

    if (thumbImg && thumbImg.naturalWidth > 0) {
        ctx.fillStyle = '#151916';
        ctx.fillRect(imgX, imgY, imgW, imgH);
        const na = thumbImg.naturalWidth / thumbImg.naturalHeight;
        const ba = imgW / imgH;
        let dw = imgW;
        let dh = imgH;
        let dx = imgX;
        let dy = imgY;
        if (na > ba) {
            dh = imgH;
            dw = dh * na;
            dx = imgX + (imgW - dw) / 2;
        } else {
            dw = imgW;
            dh = dw / na;
            dy = imgY + (imgH - dh) / 2;
        }
        ctx.drawImage(thumbImg, dx, dy, dw, dh);
        const scrim = ctx.createLinearGradient(0, imgY + imgH - 120, 0, imgY + imgH);
        scrim.addColorStop(0, 'rgba(11,13,12,0)');
        scrim.addColorStop(1, 'rgba(11,13,12,0.55)');
        ctx.fillStyle = scrim;
        ctx.fillRect(imgX, imgY, imgW, imgH);
    } else {
        // Sleek geometric certificate PDF emblem
        const pg = ctx.createLinearGradient(imgX, imgY, imgX + imgW, imgY + imgH);
        pg.addColorStop(0, '#141a16');
        pg.addColorStop(1, '#1b2620');
        ctx.fillStyle = pg;
        ctx.fillRect(imgX, imgY, imgW, imgH);

        const cx = W / 2;
        const cy = imgY + imgH / 2;
        ctx.strokeStyle = 'rgba(29, 185, 84, 0.35)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, cy, 128, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, 168, 0, Math.PI * 2);
        ctx.stroke();

        // Seal / ribbon glyph
        ctx.fillStyle = 'rgba(29, 185, 84, 0.22)';
        ctx.beginPath();
        ctx.arc(cx, cy - 12, 72, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1db954';
        ctx.lineWidth = 5;
        ctx.stroke();

        ctx.font = `700 44px ${CARD_FONT}`;
        ctx.fillStyle = '#4ade80';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('PDF', cx, cy - 10);

        ctx.font = `600 28px ${CARD_FONT}`;
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.fillText('Verified Credential', cx, cy + 104);
    }
    ctx.restore();

    // Thumbnail border
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 3;
    roundBox(ctx, imgX, imgY, imgW, imgH, 28);
    ctx.stroke();

    // Title
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 50px ${CARD_FONT}`;
    const titleLines = wrapLines(ctx, card.title, W - padX * 2, 3);
    let ty = 720;
    titleLines.forEach((ln) => {
        ctx.fillText(ln, padX, ty);
        ty += 62;
    });

    // Issuer Subtitle
    if (card.subtitle) {
        ctx.fillStyle = '#a3a3a3';
        ctx.font = `500 34px ${CARD_FONT}`;
        const subLines = wrapLines(ctx, card.subtitle, W - padX * 2, 2);
        let sy = Math.max(ty + 18, 920);
        subLines.forEach((ln) => {
            ctx.fillText(ln, padX, sy);
            sy += 44;
        });
    }

    // Bottom Divider + CTA
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padX, H - 146);
    ctx.lineTo(W - padX, H - 146);
    ctx.stroke();

    ctx.fillStyle = '#4ade80';
    ctx.font = `600 34px ${CARD_FONT}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('Click to flip & read  →', padX, H - 88);

    // Subtle corner dot
    ctx.fillStyle = '#1db954';
    ctx.beginPath();
    ctx.arc(W - padX - 10, H - 88, 10, 0, Math.PI * 2);
    ctx.fill();
}

export function mountShardCarousel(root, options = {}) {
    if (!root) return null;

    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
    root.style.position = root.style.position || 'relative';
    root.style.overflow = 'hidden';
    root.style.cursor = 'grab';
    root.style.touchAction = 'pan-y';
    root.style.userSelect = 'none';
    root.style.webkitUserSelect = 'none';
    root.setAttribute('tabindex', '0');
    root.setAttribute('role', 'region');
    root.setAttribute('aria-roledescription', 'carousel');
    root.setAttribute('aria-label', 'Certifications puzzle carousel');
    root.appendChild(canvas);

    const gl = canvas.getContext('webgl2', {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'low-power',
        preserveDrawingBuffer: false,
    });

    if (!gl) {
        return {
            setCards() {},
            step() {},
            destroy() { canvas.remove(); },
        };
    }

    const opts = {
        autoplay: options.autoplay !== false,
        delay: typeof options.delay === 'number' ? options.delay : 2.8,
        direction: options.direction === 'previous' ? 'previous' : 'next',
        glide: typeof options.glide === 'number' ? options.glide : 5,
        pauseOnHover: options.pauseOnHover !== false,
        onSelectCenter: typeof options.onSelectCenter === 'function' ? options.onSelectCenter : null,
        spacing: 4,
        cardWidth: 380,
        cardHeight: 475,
        radius: 16,
    };

    let cards = Array.isArray(options.cards) ? [...options.cards] : [];
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const stillMotion = () => !!reduced?.matches;

    let pos = 0;
    let vel = 0;
    let target = 0;
    let dragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragStartPos = 0;
    let dragNowX = 0;
    let dragNowY = 0;
    let dragScale = 1;
    let downAlong = 0;
    let downHalf = 0;
    let lastWheel = 0;
    let wheelActive = false;
    let hovering = false;
    let visible = true;
    let hidden = document.hidden;
    let viewW = 1;
    let viewH = 1;
    let cssK = 1;
    let cssW = 1;
    let cssH = 1;
    let pendingSize = true;
    let lost = false;
    let disposed = false;

    let tex = null;
    let progs = {};
    let quadVao = null;
    let shardVao = null;
    let shardBuffer = null;
    let shardCount = 0;
    let layers = 0;
    const layerReady = [];
    const imageCache = new Map();

    const scratch = document.createElement('canvas');
    scratch.width = TEX_W;
    scratch.height = TEX_H;
    const scratchCtx = scratch.getContext('2d', { willReadFrequently: true });

    function allocateCards() {
        const want = Math.max(1, cards.length);
        if (tex) gl.deleteTexture(tex);
        tex = gl.createTexture();
        layers = want;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
        const levels = Math.floor(Math.log2(Math.max(TEX_W, TEX_H))) + 1;
        gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, TEX_W, TEX_H, want);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
        if (aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
        layerReady.length = 0;
        for (let i = 0; i < want; i++) layerReady.push(false);
    }

    function buildGL() {
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.CULL_FACE);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

        progs = {
            shard: makeProgram(gl, SHARD_VS, SHARD_FS, ['aPos', 'aCell', 'aRnd', 'aEdge']),
            sheet: makeProgram(gl, SHEET_VS, SHEET_FS, ['aP']),
        };
        if (!progs.shard || !progs.sheet) return false;

        const mesh = buildShards(DEFAULT_FX.pieces, DEFAULT_FX.jagged, DEFAULT_FX.seed);
        shardVao = gl.createVertexArray();
        gl.bindVertexArray(shardVao);
        shardBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, shardBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, mesh.data, gl.STATIC_DRAW);
        shardCount = mesh.count;
        const stride = 7 * 4;
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, stride, 0);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 8);
        gl.enableVertexAttribArray(2);
        gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 16);
        gl.enableVertexAttribArray(3);
        gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 24);

        quadVao = gl.createVertexArray();
        gl.bindVertexArray(quadVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

        gl.bindVertexArray(null);
        allocateCards();
        return true;
    }

    function upload(source, layer) {
        if (lost || !tex || layer >= layers) return;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, TEX_W, TEX_H, 1, gl.RGBA, gl.UNSIGNED_BYTE, source);
        gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
        layerReady[layer] = true;
    }

    let paintQueue = [];
    let activeCardSetId = 0;

    function queueAll() {
        activeCardSetId++;
        if (Math.max(1, cards.length) !== layers) allocateCards();
        else {
            for (let i = 0; i < layerReady.length; i++) layerReady[i] = false;
        }
        paintQueue = [];
        const n = cards.length;
        for (let i = 0; i < n; i++) paintQueue.push({ layer: i, setId: activeCardSetId });
        wake();
    }

    function paintNext() {
        if (!scratchCtx) return;
        const job = paintQueue.shift();
        if (!job || job.setId !== activeCardSetId) return;
        const card = cards[job.layer];
        if (!card) return;

        // Paint immediately so card is visible even before image finishes loading
        const thumbUrl = card.thumbUrl || '';
        const cached = thumbUrl ? imageCache.get(thumbUrl) : null;
        if (cached && cached.complete && cached.naturalWidth > 0) {
            paintCertCard(scratchCtx, card, cached);
            upload(scratch, job.layer);
            return;
        }

        paintCertCard(scratchCtx, card, null);
        upload(scratch, job.layer);

        if (thumbUrl && !cached) {
            const img = new window.Image();
            img.crossOrigin = 'anonymous';
            imageCache.set(thumbUrl, img);
            const setId = job.setId;
            const layer = job.layer;
            img.addEventListener(
                'load',
                () => {
                    if (disposed || lost || setId !== activeCardSetId || layer >= cards.length) return;
                    paintCertCard(scratchCtx, cards[layer], img);
                    upload(scratch, layer);
                    wake();
                },
                { once: true }
            );
            img.src = thumbUrl;
        }
    }

    function measure() {
        const cw = root.clientWidth;
        const ch = root.clientHeight;
        if (cw < 1 || ch < 1) return;
        cssW = cw;
        cssH = ch;
        cssK = Math.min(cw / REF_W, ch / REF_H);
        pendingSize = true;
        wake();
    }

    function applySize() {
        pendingSize = false;
        let pr = Math.min(window.devicePixelRatio || 1, 2);
        const cap = 3.2e6;
        const area = cssW * cssH * pr * pr;
        if (area > cap) pr *= Math.sqrt(cap / area);
        const bw = Math.max(1, Math.round(cssW * pr));
        const bh = Math.max(1, Math.round(cssH * pr));
        if (canvas.width !== bw || canvas.height !== bh) {
            canvas.width = bw;
            canvas.height = bh;
        }
        gl.viewport(0, 0, bw, bh);
        viewW = cssW / Math.max(0.01, cssK);
        viewH = cssH / Math.max(0.01, cssK);
    }

    function bindCommon(p, cw, ch) {
        gl.useProgram(p.id);
        set2(gl, p, 'uView', viewW, viewH);
        set2(gl, p, 'uCentre', viewW / 2, viewH / 2);
        set4(gl, p, 'uPlace', 1, 0, 0, 1);
        set2(gl, p, 'uShift', 0, 0);
        set2(gl, p, 'uSize', cw, ch);
        set1(gl, p, 'uRadius', Math.min(opts.radius, Math.min(cw, ch) / 2));
        seti(gl, p, 'uTex', 0);
    }

    function drawScene() {
        const fx = DEFAULT_FX;
        const cw = opts.cardWidth;
        const ch = opts.cardHeight;
        const sp = opts.spacing / 5;
        const n = Math.max(1, layers);
        const spread = Math.max(1, viewW / REF_W);
        const base = Math.round(pos);
        const s1 = 1 - 0.339;
        const refGap = Math.max(0, fx.pitch * s1 - (CARD_W * (1 + s1)) / 2);
        const gap = refGap * sp * spread;
        const stepAt = (k) =>
            (cw * (flatScale(k - 1, fx.depth, fx.depthPower) + flatScale(k, fx.depth, fx.depthPower))) / 2 + gap;
        const centreAt = (d) => {
            const a = Math.abs(d);
            const k = Math.floor(a);
            let x = 0;
            for (let j = 1; j <= k; j++) x += stepAt(j);
            x += (a - k) * stepAt(k + 1);
            return d < 0 ? -x : x;
        };
        const p = progs.shard;
        const sheet = progs.sheet;
        const reach = spread > 1.3 ? 3 : 2;
        for (let a = reach; a >= 0; a--) {
            for (let s = -1; s <= 1; s += 2) {
                if (a === 0 && s > 0) continue;
                const i = base + a * s;
                const d = i - pos;
                const ad = Math.abs(d);
                const layer = ((i % n) + n) % n;
                if (!layerReady[layer]) continue;
                const sc = flatScale(ad, fx.depth, fx.depthPower);
                const cx = centreAt(d);
                const open = Math.max(0, Math.pow(ad, fx.openCurve) - fx.shutAt);
                const travel = fx.travel * open;
                const under = 1 - clamp01((travel - 0.6) / 1.2);
                if (under > 0) {
                    bindCommon(sheet, cw, ch);
                    set1(gl, sheet, 'uAlpha', under);
                    set1(gl, sheet, 'uLayer', layer);
                    set4(gl, sheet, 'uCrop', 0, 0, 1, 1);
                    set2(gl, sheet, 'uPose', cx, sc);
                    gl.bindVertexArray(quadVao);
                    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
                }
                if (travel <= 0) continue;
                bindCommon(p, cw, ch);
                set1(gl, p, 'uAlpha', 1);
                set1(gl, p, 'uLayer', layer);
                set4(gl, p, 'uCrop', 0, 0, 1, 1);
                set4(gl, p, 'uFlat', cx, sc, travel, fx.spin * open);
                gl.bindVertexArray(shardVao);
                gl.drawArrays(gl.TRIANGLES, 0, shardCount);
            }
        }
    }

    let raf = 0;
    let running = false;
    let lastMotion = 0;
    let carry = 0;
    let dirty = true;

    function dragPosition() {
        return dragStartPos - (dragNowX - dragStartX) * dragScale;
    }

    function stepMotion(dt) {
        if (stillMotion()) {
            pos = dragging ? dragPosition() : target;
            vel = 0;
            return dragging;
        }
        carry = Math.min(carry + dt, 0.1);
        const glide = Math.max(1, opts.glide) / 5;
        const follow = dragging ? DRAG_OMEGA : SNAP_OMEGA * glide;
        while (carry >= STEP) {
            carry -= STEP;
            if (dragging) target = dragPosition();
            const force = follow * follow * (target - pos) - 2 * follow * vel;
            vel += force * STEP;
            pos += vel * STEP;
        }
        if (!dragging && !wheelActive && Math.abs(target - pos) < 4e-4 && Math.abs(vel) < 4e-3) {
            pos = target;
            vel = 0;
            return false;
        }
        return true;
    }

    function frame(now) {
        raf = 0;
        if (!running || disposed || lost || !visible || hidden) {
            running = false;
            return;
        }
        raf = requestAnimationFrame(frame);

        const dt = lastMotion ? Math.min((now - lastMotion) / 1000, 0.05) : 1 / 60;
        lastMotion = now;

        if (wheelActive && now - lastWheel > 140) {
            wheelActive = false;
            target = Math.round(target);
        }

        const active = stepMotion(dt);
        const painting = paintQueue.length > 0;
        if (painting) {
            paintNext();
            dirty = true;
        }

        if (dirty || pendingSize || active) {
            if (pendingSize) applySize();
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            if (cards.length > 0) drawScene();
            dirty = false;
        }

        if (!active && !painting && !dirty && !pendingSize) {
            running = false;
            lastMotion = 0;
            cancelAnimationFrame(raf);
            raf = 0;
        }
    }

    function wake() {
        dirty = true;
        if (disposed || running || lost || !visible || hidden) return;
        running = true;
        if (!raf) raf = requestAnimationFrame(frame);
    }

    let autoTimer = 0;
    function scheduleAuto() {
        window.clearTimeout(autoTimer);
        if (disposed || !opts.autoplay || stillMotion()) return;
        autoTimer = window.setTimeout(autoStep, Math.max(1.2, opts.delay) * 1000);
    }
    function autoStep() {
        if (disposed) return;
        const held = opts.pauseOnHover && hovering;
        if (dragging || wheelActive || held || hidden || !visible || lost || cards.length < 2) {
            scheduleAuto();
            return;
        }
        target = Math.round(target) + (opts.direction === 'previous' ? -1 : 1);
        wake();
        scheduleAuto();
    }

    const onDown = (e) => {
        if (e.button !== 0) return;
        if (e.pointerType === 'mouse') e.preventDefault();
        const r = root.getBoundingClientRect();
        const worldPerPx = viewW / Math.max(1, r.width);
        dragScale = worldPerPx / 300;
        downAlong = (e.clientX - r.left) * worldPerPx - viewW / 2;
        downHalf = opts.cardWidth / 2;
        dragging = true;
        dragStartX = dragNowX = e.clientX;
        dragStartY = dragNowY = e.clientY;
        dragStartPos = pos;
        target = pos;
        try {
            root.setPointerCapture?.(e.pointerId);
        } catch (_) {}
        root.style.cursor = 'grabbing';
        wake();
    };
    const onMove = (e) => {
        if (!dragging) return;
        if (e.pointerType === 'mouse' && e.buttons === 0) {
            onUp();
            return;
        }
        dragNowX = e.clientX;
        dragNowY = e.clientY;
        wake();
    };
    const onUp = () => {
        if (!dragging) return;
        dragging = false;
        root.style.cursor = 'grab';
        scheduleAuto();
        const moved = Math.hypot(dragNowX - dragStartX, dragNowY - dragStartY);
        if (moved < 8) {
            if (Math.abs(downAlong) > downHalf * 0.92) {
                target = Math.round(pos) + (downAlong < 0 ? -1 : 1);
            } else {
                const n = cards.length;
                if (n > 0 && opts.onSelectCenter) {
                    const idx = ((Math.round(pos) % n) + n) % n;
                    opts.onSelectCenter(cards[idx]);
                }
            }
        } else {
            target = Math.round(pos + vel * 0.14);
        }
        wake();
    };
    const onWheel = (e) => {
        const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
        if (!horizontal) return; // Never hijack vertical page scroll
        e.preventDefault();
        target += e.deltaX / 420;
        wheelActive = true;
        lastWheel = performance.now();
        scheduleAuto();
        wake();
    };
    const onEnter = (e) => {
        if (e.pointerType === 'mouse') hovering = true;
    };
    const onLeave = () => {
        hovering = false;
    };
    const onKeyDown = (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        target = Math.round(target) + (e.key === 'ArrowLeft' ? -1 : 1);
        scheduleAuto();
        wake();
    };
    const onLost = (e) => {
        e.preventDefault();
        lost = true;
        running = false;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
    };
    const onRestored = () => {
        lost = false;
        tex = null;
        if (buildGL()) {
            pendingSize = true;
            queueAll();
        }
    };
    const onVisibility = () => {
        hidden = document.hidden;
        if (!hidden) wake();
    };

    root.addEventListener('pointerdown', onDown);
    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerup', onUp);
    root.addEventListener('pointercancel', onUp);
    root.addEventListener('lostpointercapture', onUp);
    root.addEventListener('wheel', onWheel, { passive: false });
    root.addEventListener('pointerenter', onEnter);
    root.addEventListener('pointerleave', onLeave);
    root.addEventListener('keydown', onKeyDown);
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);
    document.addEventListener('visibilitychange', onVisibility);

    const ro = new ResizeObserver(measure);
    ro.observe(root);
    const io = new IntersectionObserver((entries) => {
        visible = entries[entries.length - 1].isIntersecting;
        if (visible) wake();
    });
    io.observe(root);

    if (buildGL()) {
        measure();
        if (document.fonts?.load) {
            document.fonts
                .load(`700 48px "Space Grotesk"`, 'Elite Recognition')
                .catch(() => {})
                .finally(() => {
                    if (!disposed) queueAll();
                });
        } else {
            queueAll();
        }
        scheduleAuto();
    }

    return {
        setCards(nextCards) {
            cards = Array.isArray(nextCards) ? [...nextCards] : [];
            pos = 0;
            vel = 0;
            target = 0;
            queueAll();
            scheduleAuto();
        },
        step(dir = 1) {
            target = Math.round(target) + dir;
            scheduleAuto();
            wake();
        },
        destroy() {
            disposed = true;
            window.clearTimeout(autoTimer);
            running = false;
            if (raf) cancelAnimationFrame(raf);
            ro.disconnect();
            io.disconnect();
            root.removeEventListener('pointerdown', onDown);
            root.removeEventListener('pointermove', onMove);
            root.removeEventListener('pointerup', onUp);
            root.removeEventListener('pointercancel', onUp);
            root.removeEventListener('lostpointercapture', onUp);
            root.removeEventListener('wheel', onWheel);
            root.removeEventListener('pointerenter', onEnter);
            root.removeEventListener('pointerleave', onLeave);
            root.removeEventListener('keydown', onKeyDown);
            canvas.removeEventListener('webglcontextlost', onLost);
            canvas.removeEventListener('webglcontextrestored', onRestored);
            document.removeEventListener('visibilitychange', onVisibility);
            canvas.remove();
        },
    };
}
