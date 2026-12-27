/**
 * WhirlCarousel — Vanilla JS WebGL2 Port (Originkit WhirlCarousel).
 * Displays all projects as vibrant gradient posters with crisp white typography
 * wrapped around a spinning 3D ring with real velocity motion blur.
 * Drag to spin, hover to slow, click any poster to open its full project description modal.
 */

const REF_W = 1200;
const REF_H = 900;
const REF_ASPECT = REF_W / REF_H;

const SHUTTER_PER_STEP = 0.0125;
const MAX_SPIN = 120;
const HOVER_EASE = 0.25;
const TAP_SLOP = 7;
const TAP_TIME = 600;
const GLIDE_TAIL = 0.12;
const SUBSTEP = 1 / 120;
const SEGMENTS = 40;
const MAX_TAPS = 20;
const TAP_PX = 3;
const MAX_PIXELS = 4_200_000;
const MIN_VISIBLE = 0.4;
const MIN_DEPTH = 0.2;
const MAX_OFF_AXIS = 60;

const PALETTES = [
    { stops: ['#0a2e1a', '#15803d', '#1db954', '#6ee7b7'], angle: 135, glow: [0.78, 0.22, 0.55, 'rgba(110,231,183,0.42)'] },
    { stops: ['#3b0764', '#7e22ce', '#ec4899', '#fb7185'], angle: 125, glow: [0.22, 0.25, 0.55, 'rgba(244,114,182,0.42)'] },
    { stops: ['#7f1d1d', '#dc2626', '#f97316', '#fde047'], angle: 120, glow: [0.75, 0.28, 0.55, 'rgba(253,224,71,0.40)'] },
    { stops: ['#0c4a6e', '#0284c7', '#06b6d4', '#5eead4'], angle: 130, glow: [0.7, 0.22, 0.55, 'rgba(94,234,212,0.42)'] },
    { stops: ['#1e1b4b', '#3730a3', '#6366f1', '#38bdf8'], angle: 140, glow: [0.78, 0.22, 0.55, 'rgba(56,189,248,0.40)'] },
    { stops: ['#4c0519', '#be123c', '#f43f5e', '#fb923c'], angle: 125, glow: [0.76, 0.24, 0.55, 'rgba(251,146,60,0.42)'] },
    { stops: ['#064e3b', '#059669', '#10b981', '#a3e635'], angle: 135, glow: [0.72, 0.24, 0.55, 'rgba(163,230,53,0.36)'] },
    { stops: ['#451a03', '#b45309', '#f59e0b', '#fef08a'], angle: 120, glow: [0.78, 0.24, 0.55, 'rgba(254,240,138,0.38)'] },
    { stops: ['#172554', '#1d4ed8', '#3b82f6', '#22d3ee'], angle: 130, glow: [0.75, 0.25, 0.55, 'rgba(34,211,238,0.42)'] },
    { stops: ['#311042', '#86198f', '#d946ef', '#f472b6'], angle: 135, glow: [0.25, 0.25, 0.55, 'rgba(244,114,182,0.40)'] },
    { stops: ['#134e4a', '#0f766e', '#14b8a6', '#38bdf8'], angle: 130, glow: [0.74, 0.22, 0.55, 'rgba(56,189,248,0.42)'] },
    { stops: ['#1e293b', '#334155', '#0f766e', '#1db954'], angle: 135, glow: [0.76, 0.2, 0.55, 'rgba(29,185,84,0.45)'] },
    { stops: ['#500724', '#9d174d', '#e11d48', '#fb7185'], angle: 125, glow: [0.72, 0.26, 0.55, 'rgba(251,113,133,0.42)'] },
    { stops: ['#2e1065', '#5b21b6', '#7c3aed', '#1db954'], angle: 135, glow: [0.74, 0.24, 0.55, 'rgba(29,185,84,0.38)'] },
];

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 4) {
    const words = String(text || '').split(/\s+/);
    let line = '';
    const lines = [];
    for (let i = 0; i < words.length; i++) {
        const test = line ? `${line} ${words[i]}` : words[i];
        if (ctx.measureText(test).width > maxWidth && line) {
            lines.push(line);
            line = words[i];
            if (lines.length === maxLines - 1) break;
        } else {
            line = test;
        }
    }
    if (line && lines.length < maxLines) {
        let final = line;
        if (lines.length === maxLines - 1 && words.join(' ').length > lines.join(' ').length + line.length) {
            while (ctx.measureText(final + '…').width > maxWidth && final.length > 0) {
                final = final.slice(0, -1);
            }
            final += '…';
        }
        lines.push(final);
    }
    lines.forEach((l, idx) => ctx.fillText(l, x, y + idx * lineHeight));
    return y + lines.length * lineHeight;
}

function paintProjectPoster(project, index) {
    const W = 520;
    const H = 500;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    if (!g) return c;

    const p = PALETTES[index % PALETTES.length];
    const a = (p.angle * Math.PI) / 180;
    const cx = W / 2;
    const cy = H / 2;
    const len = Math.abs(W * Math.cos(a)) / 2 + Math.abs(H * Math.sin(a)) / 2;
    const lin = g.createLinearGradient(cx - Math.cos(a) * len, cy - Math.sin(a) * len, cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    p.stops.forEach((s, k) => lin.addColorStop(k / Math.max(1, p.stops.length - 1), s));
    g.fillStyle = lin;
    g.fillRect(0, 0, W, H);

    const [gx, gy, gr, gc] = p.glow;
    const R = gr * Math.max(W, H);
    const rad = g.createRadialGradient(gx * W, gy * H, 0, gx * W, gy * H, R);
    rad.addColorStop(0, gc);
    rad.addColorStop(1, gc.replace(/[\d.]+\)$/, '0)'));
    g.fillStyle = rad;
    g.fillRect(0, 0, W, H);

    // Subtle dark scrim for crisp white typography readability
    const scrim = g.createLinearGradient(0, 0, 0, H);
    scrim.addColorStop(0, 'rgba(0,0,0,0.28)');
    scrim.addColorStop(0.5, 'rgba(0,0,0,0.18)');
    scrim.addColorStop(1, 'rgba(0,0,0,0.72)');
    g.fillStyle = scrim;
    g.fillRect(0, 0, W, H);

    // Subtle inner hairline frame
    g.strokeStyle = 'rgba(255,255,255,0.26)';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(22, 22, W - 44, H - 44, 20);
    g.stroke();

    // Project number pill (top-left)
    const numLabel = String(index + 1).padStart(2, '0');
    g.fillStyle = 'rgba(0,0,0,0.38)';
    g.beginPath();
    g.roundRect(42, 42, 68, 34, 999);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.45)';
    g.lineWidth = 1.5;
    g.stroke();
    g.fillStyle = '#ffffff';
    g.font = '700 17px "Space Grotesk", "Segoe UI", sans-serif';
    g.textBaseline = 'middle';
    g.fillText(`#${numLabel}`, 60, 60);

    // Subtle corner cue (top-right)
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.font = '600 14px "Space Grotesk", "Segoe UI", sans-serif';
    g.textAlign = 'right';
    g.fillText('CLICK TO EXPLORE ↗', W - 44, 60);
    g.textAlign = 'left';

    // Clean title (strip leading "1. ")
    const cleanTitle = (project.title || 'Project').replace(/^\d+\.\s*/, '').trim();
    g.textBaseline = 'top';
    g.fillStyle = '#ffffff';
    g.shadowColor = 'rgba(0,0,0,0.45)';
    g.shadowBlur = 14;
    g.font = '800 38px "Space Grotesk", "Segoe UI", sans-serif';
    const afterTitleY = wrapText(g, cleanTitle, 44, 152, W - 88, 44, 3);
    g.shadowBlur = 0;

    // Subtitle
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.font = '500 20px "Space Grotesk", "Segoe UI", sans-serif';
    wrapText(g, project.subtitle || '', 44, Math.max(afterTitleY + 14, 270), W - 88, 28, 3);

    // Bottom tech pills
    const tags = (project.tags || []).slice(0, 3);
    let tx = 44;
    const ty = H - 86;
    g.font = '600 16px "Space Grotesk", "Segoe UI", sans-serif';
    g.textBaseline = 'middle';
    tags.forEach((tag) => {
        const tw = g.measureText(tag).width + 26;
        if (tx + tw > W - 44) return;
        g.fillStyle = 'rgba(255,255,255,0.18)';
        g.beginPath();
        g.roundRect(tx, ty, tw, 36, 999);
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.5)';
        g.lineWidth = 1.2;
        g.stroke();
        g.fillStyle = '#ffffff';
        g.fillText(tag, tx + 13, ty + 19);
        tx += tw + 10;
    });

    return c;
}

const VS = `#version 300 es
precision highp float;
in vec2 aP;
uniform float uA;
uniform float uR;
uniform vec2 uSize;
uniform vec2 uExt;
uniform float uTaper;
uniform float uScale;
uniform float uLeanA;
uniform float uPitchA;
uniform float uEye;
uniform float uDc;
uniform float uLens;
uniform vec2 uCentre;
uniform float uRollA;
uniform vec2 uK;
uniform vec2 uOff;
uniform float uLift;
uniform float uPivot;
uniform float uE;
out vec2 vUV;
out float vCos;
vec3 rotX(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
}
vec3 rotY(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
}
void main() {
  float u = mix(-0.5 - uExt.x, 0.5 + uExt.x, aP.x);
  float v = mix(-0.5 - uExt.y, 0.5 + uExt.y, aP.y);
  float k = 1.0 - uE;
  float sc = mix(uScale, 1.0, uE);
  vec3 L;
  vec3 nl;
  float tk = uR * uTaper * v * k;
  if (k > 1e-4) {
    float Rb = uR / k;
    float t = u * uSize.x / Rb;
    float st = sin(t), ct = cos(t), sh = sin(0.5 * t);
    L = vec3(Rb * st + tk * st, v * uSize.y, -2.0 * Rb * sh * sh + tk * ct);
    nl = normalize(vec3(st, -uR * uTaper * k / uSize.y, ct));
  } else {
    L = vec3(u * uSize.x, v * uSize.y, 0.0);
    nl = vec3(0.0, 0.0, 1.0);
  }
  L *= sc;
  vec3 C = rotY(vec3(0.0, 0.0, uR * uScale), uA);
  C.z -= uPivot;
  C = rotX(C, uLeanA);
  C.z += uPivot;
  C = rotX(vec3(C.x, C.y - uEye, C.z - uDc), uPitchA);
  vec3 F = vec3(uCentre, -uLens);
  vec3 c = mix(C, F, uE) + rotX(rotX(rotY(L, uA * k), uLeanA * k), uPitchA * k);
  vec3 n = rotX(rotX(rotY(nl, uA * k), uLeanA * k), uPitchA * k);
  vCos = dot(n, normalize(-c));
  float w = -c.z / uLens;
  vec2 s = c.xy / w - uCentre + vec2(0.0, uLift * k);
  float ra = uRollA * k;
  float cr = cos(ra), sr = sin(ra);
  s = vec2(s.x * cr + s.y * sr, -s.x * sr + s.y * cr);
  vec2 ndc = s * uK + uOff * k;
  vUV = vec2(u, v);
  gl_Position = vec4(ndc * w, 0.0, w);
}`;

const FS = `#version 300 es
precision highp float;
precision highp int;
in vec2 vUV;
in float vCos;
uniform sampler2D uTex;
uniform vec4 uCrop;
uniform vec2 uSize;
uniform float uRad;
uniform float uBlur;
uniform int uTaps;
uniform float uShade;
uniform float uAlpha;
out vec4 o;
float cover(vec2 q, vec2 qdx, vec2 qdy) {
  vec2 d = abs(q) - (uSize * 0.5 - uRad);
  vec2 m = max(d, 0.0);
  float lm = length(m);
  float sd = lm + min(max(d.x, d.y), 0.0) - uRad;
  vec2 gq = lm > 1e-4 ? m / lm : (d.x > d.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
  gq *= sign(q + 1e-6);
  float aa = max(length(vec2(dot(gq, qdx), dot(gq, qdy))), 1e-4);
  return clamp(0.5 - sd / aa, 0.0, 1.0);
}
void main() {
  if (vCos <= 0.0) discard;
  vec2 q = vUV * uSize;
  vec2 qdx = dFdx(q), qdy = dFdy(q);
  vec2 uv = vec2(vUV.x + 0.5, 0.5 - vUV.y) * uCrop.xy + uCrop.zw;
  vec4 acc;
  if (uTaps <= 1) {
    float cv = cover(q, qdx, qdy);
    acc = vec4(texture(uTex, clamp(uv, 0.0, 1.0)).rgb, 1.0) * cv;
  } else {
    float hh = uSize.y * 0.5;
    float dy = max(0.0, abs(q.y) - (hh - uRad));
    float hw = uSize.x * 0.5 - uRad + sqrt(max(uRad * uRad - dy * dy, 0.0));
    float b = uBlur * uSize.x;
    float lo = max(q.x - b, -hw);
    float hi = min(q.x + b, hw);
    if (hi <= lo) discard;
    float covH = (hi - lo) / (2.0 * b);
    float gyv = max(length(vec2(qdx.y, qdy.y)), 1e-4);
    float covV = clamp((hh - abs(q.y)) / gyv + 0.5, 0.0, 1.0);
    float gxu = max(length(vec2(qdx.x, qdy.x)), 1e-4);
    float span = (hi - lo) / gxu;
    float n = clamp(ceil(span / ${TAP_PX.toFixed(1)}), 1.0, ${MAX_TAPS.toFixed(1)});
    vec2 ts = vec2(textureSize(uTex, 0));
    vec2 gx = dFdx(uv) * ts, gy = dFdy(uv) * ts;
    float lod = max(0.0, 0.5 * log2(max(dot(gx, gx), dot(gy, gy))))
              + max(0.0, log2(span / (${TAP_PX.toFixed(1)} * ${MAX_TAPS.toFixed(1)})));
    vec3 col = vec3(0.0);
    for (int i = 0; i < ${MAX_TAPS}; i++) {
      if (float(i) >= n) break;
      float x = mix(lo, hi, (float(i) + 0.5) / n) / uSize.x;
      vec2 uv2 = clamp(vec2(x + 0.5, 0.5 - vUV.y) * uCrop.xy + uCrop.zw, 0.0, 1.0);
      col += textureLod(uTex, uv2, lod).rgb;
    }
    acc = vec4(col / n, 1.0) * (covH * covV);
  }
  float shade = 1.0 - uShade * (1.0 - clamp(vCos, 0.0, 1.0));
  o = vec4(acc.rgb * shade, acc.a) * uAlpha;
}`;

const PR = { x: 0, y: 0, cos: 0, w: 1 };
function projectRaw(g, a, v, H, sc) {
    const r = g.R * (1 + g.taper * v);
    let x = r * Math.sin(a) * sc;
    let y = v * H * sc;
    let z = r * Math.cos(a) * sc;
    let nx = Math.sin(a);
    let ny = (-g.R * g.taper) / H;
    let nz = Math.cos(a);
    const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
    nx /= nl; ny /= nl; nz /= nl;
    z -= g.pivot;
    let t = y * g.cl - z * g.sl;
    z = y * g.sl + z * g.cl + g.pivot;
    y = t;
    t = ny * g.cl - nz * g.sl;
    nz = ny * g.sl + nz * g.cl;
    ny = t;
    y -= g.eye;
    z -= g.Dc;
    t = y * g.cp - z * g.sp;
    z = y * g.sp + z * g.cp;
    y = t;
    t = ny * g.cp - nz * g.sp;
    nz = ny * g.sp + nz * g.cp;
    ny = t;
    const len = Math.sqrt(x * x + y * y + z * z) || 1;
    PR.cos = (nx * -x + ny * -y + nz * -z) / len;
    const w = -z / g.P;
    PR.w = w;
    PR.x = x / w - g.cx;
    PR.y = y / w - g.cy + g.lift;
    return PR;
}

function makeGeo(s, sc, lift, withFit = true) {
    const N = Math.max(1, Math.round(s.cards));
    const R = (N * s.W * (1 + s.gapFrac)) / (2 * Math.PI);
    const lean = (s.adv.lean * Math.PI) / 180;
    const pitch = (s.adv.lookUp * Math.PI) / 180;
    const g = {
        R,
        arc: s.W / R,
        step: (2 * Math.PI) / N,
        taper: s.adv.taper / 100,
        sc,
        cl: Math.cos(-lean),
        sl: Math.sin(-lean),
        cp: Math.cos(-pitch),
        sp: Math.sin(-pitch),
        leanA: -lean,
        pitchA: -pitch,
        eye: (s.adv.eyeHeight / 100) * s.H,
        Dc: Math.max(40, s.adv.lens) + R,
        P: Math.max(40, s.adv.lens),
        cx: 0,
        cy: 0,
        lift: 0,
        pivot: R * sc,
        fit: 1,
    };
    const top = projectRaw(g, 0, 0.5, s.H, 1).y;
    const bottom = projectRaw(g, 0, -0.5, s.H, 1).y;
    g.cy = (top + bottom) / 2;
    g.lift = lift;
    if (withFit) {
        let mx = 0;
        let my = 0;
        for (let i = 0; i <= 256; i++) {
            const a = -Math.PI + (i / 256) * 2 * Math.PI;
            for (let v = -0.5; v <= 0.5; v += 0.25) {
                projectRaw(g, a, v, s.H, 1);
                if (PR.cos <= 0 || PR.w <= 0) continue;
                mx = Math.max(mx, Math.abs(PR.x));
                my = Math.max(my, Math.abs(PR.y));
            }
        }
        g.fit = Math.min(1, (0.97 * REF_W) / 2 / Math.max(1, mx), (0.97 * REF_H) / 2 / Math.max(1, my));
    }
    return g;
}

export function mountWhirlCarousel(root, { projects = [], onSelectProject } = {}) {
    if (!root || projects.length === 0) return null;

    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y;user-select:none;';
    root.appendChild(canvas);

    const S = {
        cards: 10,
        gapFrac: 0.3,
        W: 465,
        H: 455,
        radius: 18,
        motionBlur: 3,
        speed: 1.15,
        dir: -1,
        placement: { x: 0, y: 0, angle: 0, tilt: 0 },
        entrance: { animate: true, delay: 0, duration: 0.9 },
        interaction: { drag: true, sensitivity: 2.5, hoverSlow: 4.5, tapOpen: true },
        adv: {
            lens: 440,
            lean: 10,
            lookUp: 6,
            eyeHeight: 25,
            taper: -8,
            sideShade: 12,
            blurCap: 35,
            introSpin: 160,
            glide: 0.9,
            pixelRatio: 2,
        },
    };

    const gl = canvas.getContext('webgl2', {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
        powerPreference: 'low-power',
    });
    if (!gl) {
        canvas.remove();
        return null;
    }

    const compile = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
            console.warn('WhirlCarousel shader error:', gl.getShaderInfoLog(s));
            return null;
        }
        return s;
    };
    const vs = compile(gl.VERTEX_SHADER, VS);
    const fs = compile(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.bindAttribLocation(prog, 0, 'aP');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.warn('WhirlCarousel link error:', gl.getProgramInfoLog(prog));
        return null;
    }

    const U = {};
    [
        'uA', 'uR', 'uSize', 'uExt', 'uTaper', 'uScale', 'uLeanA', 'uPitchA', 'uEye', 'uDc', 'uLens', 'uE',
        'uCentre', 'uRollA', 'uK', 'uOff', 'uLift', 'uPivot', 'uTex', 'uCrop', 'uRad', 'uBlur', 'uTaps',
        'uShade', 'uAlpha',
    ].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });

    const verts = new Float32Array(SEGMENTS * 6 * 2);
    let kIdx = 0;
    for (let i = 0; i < SEGMENTS; i++) {
        const a = i / SEGMENTS;
        const b = (i + 1) / SEGMENTS;
        for (const q of [a, 0, b, 0, a, 1, a, 1, b, 0, b, 1]) verts[kIdx++] = q;
    }
    const vertCount = SEGMENTS * 6;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const maxAniso = aniso ? Math.min(8, gl.getParameter(0x84ff)) : 1;

    gl.useProgram(prog);
    gl.uniform1i(U.uTex, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const textures = projects.map((proj, idx) => {
        const poster = paintProjectPoster(proj, idx);
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, poster);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
        return { tex, w: poster.width, h: poster.height };
    });

    let cssW = Math.max(1, root.offsetWidth);
    let cssH = Math.max(1, root.offsetHeight);
    let bufW = 0;
    let bufH = 0;
    const applyResize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, S.adv.pixelRatio);
        let w = Math.max(1, Math.round(cssW * dpr));
        let h = Math.max(1, Math.round(cssH * dpr));
        if (w * h > MAX_PIXELS) {
            const f = Math.sqrt(MAX_PIXELS / (w * h));
            w = Math.max(1, Math.round(w * f));
            h = Math.max(1, Math.round(h * f));
        }
        bufW = w;
        bufH = h;
        canvas.width = w;
        canvas.height = h;
    };
    applyResize();

    let theta = 0;
    let omega = 0;
    let introAngle = 0;
    let visTheta = 0;
    let omegaVis = 0;
    let hover = 0;
    let hovering = false;
    let entranceT = -1;
    let entranceDone = false;
    let acc = 0;

    let dragging = false;
    let dragId = -1;
    let dragTheta0 = 0;
    let dragPhi0 = 0;
    let dragTarget = 0;
    let downX = 0;
    let downY = 0;
    let downT = 0;
    let downId = -1;
    let omegaAtDown = 0;
    const samples = [];

    let raf = 0;
    let visible = true;
    let lastStep = 0;
    let disposed = false;

    const entranceState = () => {
        const e = S.entrance;
        if (!e.animate || entranceDone) return { sc: 1, alpha: 1, lift: 0, p: 1 };
        if (entranceT < 0) return { sc: 0.45, alpha: 0, lift: 0, p: 0 };
        const p = clamp((entranceT - e.delay) / e.duration, 0, 1);
        const q = 1 - Math.pow(1 - p, 3);
        return { sc: 0.45 + 0.55 * q, alpha: clamp(p / 0.3, 0, 1), lift: (1 - q) * 0.25 * S.H, p };
    };

    const phiAt = (g, x) => {
        let aMax = Math.PI / 2;
        for (let a = 0.02; a < Math.PI; a += 0.02) {
            projectRaw(g, a, 0, S.H, 1);
            if (PR.cos <= 0.02) { aMax = a - 0.02; break; }
        }
        const xr = projectRaw(g, aMax, 0, S.H, 1).x;
        const xl = projectRaw(g, -aMax, 0, S.H, 1).x;
        const x0 = projectRaw(g, 0, 0, S.H, 1).x;
        const slope0 = 0.01 / Math.max(1e-6, projectRaw(g, 0.01, 0, S.H, 1).x - x0);
        if (x >= xr) return aMax + (x - xr) * slope0;
        if (x <= xl) return -aMax + (x - xl) * slope0;
        let lo = -aMax;
        let hi = aMax;
        for (let i = 0; i < 24; i++) {
            const m = (lo + hi) / 2;
            if (projectRaw(g, m, 0, S.H, 1).x < x) lo = m;
            else hi = m;
        }
        return (lo + hi) / 2;
    };

    const pointerToView = (u, v, fit) => {
        const k = (Math.min(cssH, cssW / REF_ASPECT) / REF_H) * fit;
        return { x: ((u - 0.5) * cssW) / k, y: ((0.5 - v) * cssH) / k };
    };

    const pick = (u, v) => {
        const st = entranceState();
        const g = makeGeo(S, st.sc, st.lift);
        const p = pointerToView(u, v, g.fit);
        let a = phiAt(g, p.x);
        let h = 0;
        for (let i = 0; i < 12; i++) {
            projectRaw(g, a, h, S.H, g.sc);
            const fx = PR.x - p.x;
            const fy = PR.y - p.y;
            if (fx * fx + fy * fy < 0.01) break;
            projectRaw(g, a + 1e-4, h, S.H, g.sc);
            const ax = (PR.x - p.x - fx) / 1e-4;
            const ay = (PR.y - p.y - fy) / 1e-4;
            projectRaw(g, a, h + 1e-4, S.H, g.sc);
            const hx = (PR.x - p.x - fx) / 1e-4;
            const hy = (PR.y - p.y - fy) / 1e-4;
            const det = ax * hy - ay * hx;
            if (Math.abs(det) < 1e-9) return null;
            a = clamp(a - (fx * hy - fy * hx) / det, -Math.PI, Math.PI);
            h = clamp(h - (ax * fy - ay * fx) / det, -2, 2);
        }
        projectRaw(g, a, h, S.H, g.sc);
        if (Math.hypot(PR.x - p.x, PR.y - p.y) > 4 || Math.abs(h) > 0.5 || PR.cos <= 0) return null;
        const total = theta + introAngle;
        const sIdx = Math.round((a - total) / g.step);
        if (Math.abs(a - (total + sIdx * g.step)) > g.arc / 2) return null;
        return sIdx;
    };

    const autoRate = () => {
        const base = MAX_SPIN * (S.speed / 10) * (S.speed / 10);
        return S.dir * ((base * Math.PI) / 180) * (1 - (S.interaction.hoverSlow / 10) * hover);
    };

    const step = (dt) => {
        if (S.entrance.animate && !entranceDone) {
            if (entranceT >= 0) {
                entranceT += dt;
                if (entranceT >= S.entrance.delay + S.entrance.duration) entranceDone = true;
            }
        }
        if (S.entrance.animate) {
            const st = entranceState();
            const A = (((S.adv.introSpin * Math.PI) / 180) * S.entrance.duration) / 3;
            introAngle = S.dir * A * (1 - Math.pow(1 - st.p, 3));
        }
        const ht = hovering && !dragging ? 1 : 0;
        hover += (ht - hover) * (1 - Math.exp(-dt / HOVER_EASE));
        acc += dt;
        const target = autoRate();
        while (acc >= SUBSTEP) {
            acc -= SUBSTEP;
            if (dragging) theta = dragTarget;
            else {
                omega += (target - omega) * (1 - Math.exp(-SUBSTEP / S.adv.glide));
                const left = target - omega;
                const tail = GLIDE_TAIL * SUBSTEP;
                omega = Math.abs(left) <= tail ? target : omega + Math.sign(left) * tail;
                theta += omega * SUBSTEP;
            }
        }
        const total = theta + introAngle;
        const inst = dt > 0 ? (total - visTheta) / dt : 0;
        visTheta = total;
        omegaVis += (inst - omegaVis) * (1 - Math.exp(-dt / 0.05));
    };

    const draw = () => {
        const N = S.cards;
        const st = entranceState();
        const g = makeGeo(S, st.sc, st.lift);
        gl.viewport(0, 0, bufW, bufH);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        if (st.alpha <= 0 || cssW <= 0 || cssH <= 0) return;

        gl.useProgram(prog);
        gl.bindVertexArray(vao);
        const k = (Math.min(cssH, cssW / REF_ASPECT) / REF_H) * g.fit;
        const devPerRef = k * (bufW / cssW);
        let blurArc = Math.abs(omegaVis) * S.motionBlur * SHUTTER_PER_STEP;
        blurArc = Math.min(blurArc, (S.adv.blurCap / 100) * g.arc);
        const blurHalfU = blurArc / g.arc / 2;
        const frontScale = (g.P / (g.Dc - g.R)) * g.sc;
        const blurPx = blurArc * g.R * frontScale * devPerRef;
        const taps = blurPx > 1 ? 2 : 1;
        const marginRef = 2 / Math.max(1e-3, devPerRef) / Math.max(0.2, g.sc);
        const extU = (taps > 1 ? blurHalfU : 0) + marginRef / S.W;
        const extV = marginRef / S.H;

        gl.uniform1f(U.uE, 0);
        gl.uniform1f(U.uR, g.R);
        gl.uniform2f(U.uSize, S.W, S.H);
        gl.uniform2f(U.uExt, extU, extV);
        gl.uniform1f(U.uTaper, g.taper);
        gl.uniform1f(U.uScale, g.sc);
        gl.uniform1f(U.uLeanA, g.leanA);
        gl.uniform1f(U.uPitchA, g.pitchA);
        gl.uniform1f(U.uEye, g.eye);
        gl.uniform1f(U.uDc, g.Dc);
        gl.uniform1f(U.uLens, g.P);
        gl.uniform2f(U.uCentre, g.cx, g.cy);
        gl.uniform1f(U.uLift, g.lift);
        gl.uniform1f(U.uPivot, g.pivot);
        gl.uniform1f(U.uRollA, 0);
        gl.uniform2f(U.uK, (2 * k) / cssW, (2 * k) / cssH);
        gl.uniform2f(U.uOff, 0, 0);
        gl.uniform1f(U.uRad, S.radius);
        gl.uniform1f(U.uBlur, taps > 1 ? blurHalfU : 0);
        gl.uniform1i(U.uTaps, taps);
        gl.uniform1f(U.uShade, S.adv.sideShade / 100);
        gl.uniform1f(U.uAlpha, st.alpha);
        gl.activeTexture(gl.TEXTURE0);

        const total = theta + introAngle;
        const sMin = Math.ceil((-Math.PI - total) / g.step + 1e-9);
        const M = textures.length;
        for (let j = 0; j < N; j++) {
            const s = sMin + j;
            const a = total + s * g.step;
            let seen = false;
            for (let ui = -1; ui <= 1 && !seen; ui += 0.5) {
                const aa = a + ui * (0.5 + extU) * g.arc;
                for (let vi = -0.5; vi <= 0.5; vi += 1) {
                    projectRaw(g, aa, vi, S.H, g.sc);
                    if (PR.cos > 0) { seen = true; break; }
                }
            }
            if (!seen) continue;
            const entry = textures[((s % M) + M) % M];
            gl.bindTexture(gl.TEXTURE_2D, entry.tex);
            const ia = entry.w / Math.max(1, entry.h);
            const sx = ia > 1 ? 1 / ia : 1;
            const sy = ia <= 1 ? ia : 1;
            gl.uniform4f(U.uCrop, sx, sy, (1 - sx) / 2, (1 - sy) / 2);
            gl.uniform1f(U.uA, a);
            gl.drawArrays(gl.TRIANGLES, 0, vertCount);
        }
        gl.bindVertexArray(null);
    };

    const tick = (now) => {
        raf = 0;
        if (disposed || !visible || document.hidden) return;
        const dtMs = lastStep && now - lastStep < 100 ? now - lastStep : 1000 / 60;
        lastStep = now;
        if (entranceT < 0 && S.entrance.animate) entranceT = 0;
        step(dtMs / 1000);
        draw();
        raf = requestAnimationFrame(tick);
    };

    const wake = () => {
        if (!raf && visible && !document.hidden && !disposed) {
            raf = requestAnimationFrame(tick);
        }
    };

    const onDown = (e) => {
        if (e.button > 0) return;
        downX = e.clientX;
        downY = e.clientY;
        downT = performance.now();
        downId = e.pointerId;
        omegaAtDown = omega;
        const r = root.getBoundingClientRect();
        const st = entranceState();
        const g = makeGeo(S, st.sc, st.lift);
        const v = pointerToView((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, g.fit);
        dragging = true;
        dragId = e.pointerId;
        dragTheta0 = theta;
        dragTarget = theta;
        dragPhi0 = phiAt(g, v.x);
        omega = 0;
        samples.length = 0;
        samples.push({ t: performance.now(), th: theta });
        try { root.setPointerCapture(e.pointerId); } catch (_) {}
        root.style.cursor = 'grabbing';
        wake();
    };

    const onMove = (e) => {
        hovering = true;
        if (!dragging || e.pointerId !== dragId) return;
        const r = root.getBoundingClientRect();
        const st = entranceState();
        const g = makeGeo(S, st.sc, st.lift);
        const v = pointerToView((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, g.fit);
        dragTarget = dragTheta0 + (phiAt(g, v.x) - dragPhi0) * (S.interaction.sensitivity / 5);
        const t = performance.now();
        samples.push({ t, th: dragTarget });
        while (samples.length > 2 && t - samples[0].t > 100) samples.shift();
        wake();
    };

    const onUp = (e) => {
        if (e.pointerId === downId) {
            downId = -1;
            const tap = e.type === 'pointerup' && Math.hypot(e.clientX - downX, e.clientY - downY) < TAP_SLOP && performance.now() - downT < TAP_TIME;
            if (dragging) {
                dragging = false;
                theta = dragTarget;
                const t = performance.now();
                const last = samples[samples.length - 1];
                const first = samples[0];
                if (tap) omega = omegaAtDown;
                else if (last && first && last !== first && t - last.t < 60 && last.t - first.t > 5) {
                    omega = clamp(((last.th - first.th) / (last.t - first.t)) * 1000, -14, 14);
                } else omega = 0;
                try { root.releasePointerCapture(dragId); } catch (_) {}
                dragId = -1;
                root.style.cursor = 'grab';
            }
            if (tap && typeof onSelectProject === 'function') {
                const r = root.getBoundingClientRect();
                const sIdx = pick((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
                if (sIdx !== null) {
                    const idx = ((sIdx % projects.length) + projects.length) % projects.length;
                    onSelectProject(projects[idx], idx);
                }
            }
        }
    };

    const onLeave = () => { hovering = false; };
    root.style.cursor = 'grab';
    root.addEventListener('pointerdown', onDown);
    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerup', onUp);
    root.addEventListener('pointercancel', onUp);
    root.addEventListener('pointerleave', onLeave);

    const ro = new ResizeObserver((entries) => {
        const cr = entries[0].contentRect;
        if (cr.width > 0 && cr.height > 0) {
            cssW = cr.width;
            cssH = cr.height;
            applyResize();
            wake();
        }
    });
    ro.observe(root);

    const io = new IntersectionObserver((entries) => {
        visible = entries[entries.length - 1].isIntersecting;
        if (visible) {
            lastStep = 0;
            wake();
        }
    });
    io.observe(root);

    wake();

    return {
        destroy() {
            disposed = true;
            cancelAnimationFrame(raf);
            ro.disconnect();
            io.disconnect();
            root.removeEventListener('pointerdown', onDown);
            root.removeEventListener('pointermove', onMove);
            root.removeEventListener('pointerup', onUp);
            root.removeEventListener('pointercancel', onUp);
            root.removeEventListener('pointerleave', onLeave);
            textures.forEach((t) => gl.deleteTexture(t.tex));
            canvas.remove();
        },
        wake,
    };
}
