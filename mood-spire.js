/**
 * MoodSpire — Interactive 2×2 3D Location Keycap Block (Three.js r136 compatible)
 * Exact reference palette from uploaded keycap render:
 *   - DEL: White solid plastic (#E2E6EE, black ink)
 *   - NCR: Electric violet translucent glass (#7C1FFF, white ink, visible '+' cross-stem)
 *   - GGN: White solid plastic (#E2E6EE, black ink)
 *   - BLR: Electric lime-green glowing cap (#9CF55A, black ink)
 *
 * Clicking ANY of the 4 keys smoothly turns/flips that key into a lime-green ':)' smiley cap
 * (and clicking it again flips it back to its city short form).
 */
import * as THREE from 'three';

const CAP_H = 0.5;
const R_BASE = 0.14;
const R_TOP = 0.15;
const EDGE_R = 0.07;
const FOOT = 0.018;
const WALL_BULGE = 1.5;
const TOP_SHARE = 0.82;
const FILL = 0.8;

const SCATTER = [
    [-6, -0.5],
    [1, 0],
    [-6, 0.5],
    [6, -0.3],
];

const PRESS_TRAVEL = 0.2;
const SINK_SHADE = 0.36;
const PRESS_SHRINK = 0.055;
const DROP_SHARE = 0.2;
const DROP_SPIN = 6;
const STAGGER = 0.09;
const TYPE_LEAD = 0.6;
const TYPE_BEAT = 0.26;
const TYPE_HOLD = 0.13;
const TYPE_REST = 3.0;
const CELL_H = 0.024;
const CELL_W = 0.032;
const LEGEND_MAX = 0.6;
const GLYPH_CELL = 0.034;
const INK_SPREAD = 0.15;
const MOOD_HOP = 0.12;
const MOOD_WOBBLE = 7;
const GRAIN_FREQ = 190;
const GRAIN_AMP = 0.02;
const MAX_PIXELS = 1.6e6;
const DEG = Math.PI / 180;

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

const COLORS = {
    solid: '#D8DDE6',   // studio white-grey matching Image 2
    glass: '#5B0EE0',   // deep saturated electric violet matching Image 2
    glow: '#84F030',    // vivid electric lime-green matching Image 2
    ink: '#0A0A0A',
    glassInk: '#FFFFFF',
};

const CITY_KEYS = [
    { legend: 'DEL', finish: 'solid', color: COLORS.solid, ink: COLORS.ink },
    { legend: 'NCR', finish: 'glass', color: COLORS.glass, ink: COLORS.glassInk },
    { legend: 'GGN', finish: 'solid', color: COLORS.solid, ink: COLORS.ink },
    { legend: 'BLR', finish: 'glow', color: COLORS.glow, ink: COLORS.ink },
];

const SMILEY_KEY = {
    legend: ':)',
    finish: 'glow',
    color: COLORS.glow,
    ink: COLORS.ink,
};

const FONT = {
    B: '####.|#...#|#...#|####.|#...#|#...#|####.',
    C: '.###.|#...#|#....|#....|#....|#...#|.###.',
    D: '####.|#...#|#...#|#...#|#...#|#...#|####.',
    E: '#####|#....|#....|####.|#....|#....|#####',
    G: '.###.|#...#|#....|#.###|#...#|#...#|.####',
    L: '#....|#....|#....|#....|#....|#....|#####',
    N: '#...#|#...#|##..#|#.#.#|#..##|#...#|#...#',
    R: '####.|#...#|#...#|####.|#.#..|#..#.|#...#',
};

const SMILE = [
    '.###.....###.',
    '#...#...#...#',
    '#...#...#...#',
    '.............',
    '.............',
    '#...........#',
    '#...........#',
    '.#.........#.',
    '..#.......#..',
    '...#######...',
].join('|');

const isFace = (legend) => legend.trim() === ':)';

const cellsOf = (bitmap) => {
    const out = [];
    bitmap.split('|').forEach((row, y) => {
        for (let x = 0; x < row.length; x++) if (row[x] === '#') out.push([x, y]);
    });
    return out;
};

function buildGlyph(legend) {
    const text = String(legend || '').trim();
    if (!text) return null;
    const lit = [];
    let cw = CELL_W;
    let ch = CELL_H;
    if (isFace(text)) {
        lit.push(...cellsOf(SMILE));
        cw = ch = GLYPH_CELL;
    } else {
        let x = 0;
        for (const c of Array.from(text)) {
            if (c === ' ') {
                x += 3;
                continue;
            }
            const g = FONT[c.toUpperCase()];
            if (!g) continue;
            const cLit = cellsOf(g);
            if (!cLit.length) continue;
            const c0 = Math.min(...cLit.map((p) => p[0]));
            const c1 = Math.max(...cLit.map((p) => p[0]));
            cLit.forEach(([cx, cy]) => lit.push([x + cx - c0, cy]));
            x += c1 - c0 + 2;
        }
    }
    if (!lit.length) return null;
    const x0 = Math.min(...lit.map((p) => p[0]));
    const x1 = Math.max(...lit.map((p) => p[0])) + 1;
    const y0 = Math.min(...lit.map((p) => p[1]));
    const y1 = Math.max(...lit.map((p) => p[1])) + 1;
    const cols = x1 - x0;
    const rows = y1 - y0;
    const fit = Math.min(1, LEGEND_MAX / (cols * cw));
    const data = new Uint8Array(cols * rows * 4);
    lit.forEach(([x, y]) => {
        const idx = ((y - y0) * cols + (x - x0)) * 4;
        data[idx] = 255;
        data[idx + 1] = 255;
        data[idx + 2] = 255;
        data[idx + 3] = 255;
    });
    return { cols, rows, cw: cw * fit, ch: ch * fit, data };
}

function capGeometry(s) {
    const ARC = 12;
    const SIDE = 14;
    const corners = [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
    ];
    const samples = [];
    for (let k = 0; k < 4; k++) {
        const [sx, sz] = corners[k];
        const [nx, nz] = corners[(k + 1) % 4];
        for (let q = 0; q <= ARC; q++) {
            const ang = (k + q / ARC) * (Math.PI / 2);
            const p = { sx, sz, c: Math.cos(ang), s: Math.sin(ang) };
            samples.push({ a: p, b: p, t: 0 });
        }
        const endAng = (k + 1) * (Math.PI / 2);
        const a = { sx, sz, c: Math.cos(endAng), s: Math.sin(endAng) };
        const b = { sx: nx, sz: nz, c: Math.cos(endAng), s: Math.sin(endAng) };
        for (let q = 1; q <= SIDE; q++) samples.push({ a, b, t: q / (SIDE + 1) });
    }
    const M = samples.length;
    const rings = [];
    const ys = s.height - EDGE_R;
    const foot = s.open ? 0 : FOOT;
    for (let q = 0; q < (foot ? 4 : 0); q++) {
        const a = (q / 4) * (Math.PI / 2);
        const inset = foot * (1 - Math.sin(a));
        rings.push([s.base - inset, R_BASE - inset, foot * (1 - Math.cos(a))]);
    }
    for (let q = 0; q <= 10; q++) {
        const t = q / 10;
        rings.push([lerp(s.base, s.top, Math.pow(t, WALL_BULGE)), lerp(R_BASE, R_TOP, t), foot + t * (ys - foot)]);
    }
    for (let q = 1; q <= (s.open ? 0 : 6); q++) {
        const f = (q / 6) * (Math.PI / 2);
        const inset = EDGE_R * (1 - Math.cos(f));
        rings.push([s.top - inset, Math.max(0.01, R_TOP - inset), ys + EDGE_R * Math.sin(f)]);
    }
    const h0 = s.top - EDGE_R;
    const r0 = R_TOP - EDGE_R;
    for (let q = 1; q <= (s.open ? 0 : 22); q++) {
        const f = 1 - q / 22;
        rings.push([h0 * f, Math.max(0.001, r0 * f), s.height]);
    }
    const pos = new Float32Array(rings.length * M * 3);
    let o = 0;
    const at = (p, h, r) => [p.sx * (h - r) + r * p.c, p.sz * (h - r) + r * p.s];
    rings.forEach(([h, r, y]) => {
        const rr = Math.min(r, h);
        for (const sm of samples) {
            const [ax, az] = at(sm.a, h, rr);
            const [bx, bz] = at(sm.b, h, rr);
            const x = lerp(ax, bx, sm.t);
            const z = lerp(az, bz, sm.t);
            let yy = y;
            if (!s.open && s.dish > 0) {
                const into = clamp((y - (ys - 0.16)) / 0.16);
                const v = clamp(Math.abs(z) / s.top);
                yy = y - s.dish * (1 - v * v) * into * into;
            }
            pos[o++] = x;
            pos[o++] = yy;
            pos[o++] = z;
        }
    });
    const idx = [];
    for (let k = 0; k < rings.length - 1; k++) {
        for (let m = 0; m < M; m++) {
            const a = k * M + m;
            const b = k * M + ((m + 1) % M);
            const c = a + M;
            const d = b + M;
            idx.push(a, c, b, b, c, d);
        }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
}

const PRINT_HEAD = `
varying vec3 vObjP;
varying vec3 vObjN;
uniform sampler2D uGlyph;
uniform vec2 uGrid;
uniform vec2 uCell;
uniform vec3 uInk;
uniform float uInkGlow;
uniform vec3 uGlowCol;
uniform vec3 uNbrUp;
uniform vec3 uNbrDown;
uniform vec3 uNbrLeft;
uniform vec3 uNbrRight;
uniform float uSink;
uniform float uCapH;
uniform float uGrain;
float msHash(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
}
float msNoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = mix(mix(msHash(i), msHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(msHash(i + vec3(0.0, 1.0, 0.0)), msHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y);
    float b = mix(mix(msHash(i + vec3(0.0, 0.0, 1.0)), msHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(msHash(i + vec3(0.0, 1.0, 1.0)), msHash(i + vec3(1.0)), f.x), f.y);
    return mix(a, b, f.z);
}
float msCell(vec2 g) {
    if (g.x < 0.0 || g.y < 0.0 || g.x >= uGrid.x || g.y >= uGrid.y) return 0.0;
    vec2 c = floor(g);
    return texture2D(uGlyph, (c + 0.5) / uGrid).r;
}
float msInk(vec2 g) {
    const float B = ${INK_SPREAD.toFixed(3)};
    return max(max(msCell(g + vec2(-B, -B)), msCell(g + vec2(B, -B))), max(msCell(g + vec2(-B, B)), msCell(g + vec2(B, B))));
}
`;

const PRINT_BODY = `
float printA = 0.0;
{
    vec3 on = normalize(vObjN);
    float topW = smoothstep(0.35, 0.7, on.y);
    vec2 g = vObjP.xz / uCell + 0.5 * uGrid;
    vec2 d = min(fwidth(g) * 0.33, vec2(0.45));
    float a = 0.25 * (msInk(g - d) + msInk(g + vec2(d.x, -d.y)) + msInk(g + vec2(-d.x, d.y)) + msInk(g + d));
    printA = a * topW;
    diffuseColor.rgb = mix(diffuseColor.rgb, uInk, printA);
}
`;

const GRAIN_BODY = `
{
    vec3 q = vObjP * ${GRAIN_FREQ.toFixed(1)};
    float k = uGrain * (1.0 - smoothstep(1.2, 2.6, length(fwidth(q)))) * (1.0 - printA);
    if (k > 0.0) {
        vec3 jit = vec3(msNoise(q), msNoise(q + 19.7), msNoise(q + 41.3)) - 0.5;
        normal = normalize(normal + jit * k);
    }
}
`;

const EMIT_BODY = `
{
    vec3 on = normalize(vObjN);
    totalEmissiveRadiance += uInk * uInkGlow * printA;
    float wall = 1.0 - smoothstep(0.5, 0.9, on.y);
    totalEmissiveRadiance += uGlowCol * mix(1.0, 0.22, wall) * (1.0 - printA);
    float low = 1.0 - 0.65 * smoothstep(0.0, uCapH, vObjP.y);
    vec3 nb = uNbrDown * smoothstep(0.15, 0.75, on.z) + uNbrUp * smoothstep(0.15, 0.75, -on.z)
            + uNbrRight * smoothstep(0.15, 0.75, on.x) + uNbrLeft * smoothstep(0.15, 0.75, -on.x);
    totalEmissiveRadiance += nb * wall * low;
}
`;

const SHADE_BODY = `
{
    float ao = mix(0.62, 1.0, smoothstep(-0.02, uCapH * 0.7, vObjP.y)) * (1.0 - uSink);
    outgoingLight = (outgoingLight - totalEmissiveRadiance) * ao + totalEmissiveRadiance;
}
`;

function hookCap(mat, uniforms) {
    mat.customProgramCacheKey = () => 'moodspire-cap-v7';
    mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, uniforms);
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vObjP;\nvarying vec3 vObjN;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position;\nvObjN = normal;');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\n' + PRINT_HEAD)
            .replace('#include <map_fragment>', '#include <map_fragment>\n' + PRINT_BODY)
            .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + GRAIN_BODY)
            .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + EMIT_BODY)
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.75, printA);')
            .replace('#include <dithering_fragment>', SHADE_BODY + '\n#include <dithering_fragment>');

        if (THREE.ShaderChunk.transmission_fragment && sh.fragmentShader.includes('#include <transmission_fragment>')) {
            sh.fragmentShader = sh.fragmentShader.replace(
                '#include <transmission_fragment>',
                THREE.ShaderChunk.transmission_fragment.replace(
                    'material.transmission = transmission;',
                    'material.transmission = transmission * (1.0 - printA);'
                )
            );
        }
    };
}

function buildStudio(renderer) {
    const env = new THREE.Scene();
    env.background = new THREE.Color(0x050505);
    const panel = (w, h, c, x, y, z, k = 1) => {
        const mat = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
        mat.color.multiplyScalar(k);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
        m.position.set(x, y, z);
        m.lookAt(0, 0, 0);
        env.add(m);
        return m;
    };
    const parts = [
        panel(6, 6, 0x222222, 0, 0, 8),
        panel(2.4, 1.4, 0xffffff, 2.5, 4, 7, 1.6),
        panel(4, 11, 0xffffff, 7, 1.5, -1.5, 6.5),
        panel(1.6, 9, 0xffffff, -7, 2, -1, 2.4),
        panel(9, 1.6, 0xffffff, 0, 7, -1, 2.8),
    ];
    const pmrem = new THREE.PMREMGenerator(renderer);
    const rt = pmrem.fromScene(env, 0.04);
    pmrem.dispose();
    parts.forEach((m) => {
        m.geometry.dispose();
        m.material.dispose();
    });
    return rt;
}

export function mountMoodSpire(root) {
    if (!root) return null;

    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({
            antialias: true,
            alpha: true,
            premultipliedAlpha: true,
            powerPreference: 'low-power',
        });
    } catch (err) {
        console.warn('MoodSpire WebGL unavailable:', err);
        return null;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;

    const canvas = renderer.domElement;
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y;cursor:pointer;';
    root.style.position = root.style.position || 'relative';
    root.style.overflow = 'hidden';
    root.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(10, 1, 0.5, 400);
    const env = buildStudio(renderer);
    scene.environment = env.texture;

    const stack = new THREE.Group();
    scene.add(stack);

    const key = new THREE.DirectionalLight(0xffffff, 1.35);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.025;
    scene.add(key, key.target);

    const fill = new THREE.DirectionalLight(0xffffff, 0.32);
    fill.position.set(-4, -1, 6);
    scene.add(fill);

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x111115, 0.34);
    scene.add(hemi);

    const glint = new THREE.PointLight(0xffffff, 0, 2.8, 2);
    glint.position.set(0, 0, CAP_H + 0.9);
    scene.add(glint);

    const gap = 0.036;
    const dish = 0.05;
    const base = 0.5 - gap / 2;
    const shape = { base, top: base * TOP_SHARE, height: CAP_H, dish };
    const capGeo = capGeometry(shape);
    const innerGeo = capGeometry({ ...shape, base: base - 0.07, top: shape.top - 0.09, height: CAP_H - 0.06, open: true });
    const housingGeo = capGeometry({ base: base - 0.06, top: base - 0.08, height: 0.12, dish: 0 });
    const tubeGeo = new THREE.CylinderGeometry(0.11, 0.11, CAP_H - 0.1, 24, 1, true).translate(0, (CAP_H - 0.1) / 2 - 0.02, 0);
    const rimGeo = new THREE.TorusGeometry(0.11, 0.036, 12, 32).rotateX(Math.PI / 2).translate(0, CAP_H - 0.12, 0);
    const slotGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.16, 10).rotateZ(Math.PI / 2).translate(0, CAP_H - 0.16, 0);
    const reach = shape.top - 0.05;
    const ribLen = Math.max(0.05, reach - 0.16);
    const ribGeo = new THREE.CylinderGeometry(0.052, 0.052, ribLen, 10).rotateZ(Math.PI / 2).translate(0.12 + ribLen / 2, CAP_H - 0.13, 0);

    const blankGlyph = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    blankGlyph.needsUpdate = true;

    const caps = [];
    const meshes = [];
    const isSmiley = [false, false, false, false];
    const flipAnim = [-1, -1, -1, -1]; // -1 idle, 0..1 active 3D turn
    const flipSwapped = [false, false, false, false];

    function setLegend(c, legend) {
        if (c.glyph && c.glyph !== blankGlyph) c.glyph.dispose();
        const g = buildGlyph(legend);
        if (g) {
            const t = new THREE.DataTexture(g.data, g.cols, g.rows, THREE.RGBAFormat);
            t.magFilter = THREE.NearestFilter;
            t.minFilter = THREE.NearestFilter;
            t.generateMipmaps = false;
            t.flipY = false;
            t.needsUpdate = true;
            c.glyph = t;
            c.uni.uGrid.value.set(g.cols, g.rows);
            c.uni.uCell.value.set(g.cw, g.ch);
        } else {
            c.glyph = blankGlyph;
            c.uni.uGrid.value.set(0, 0);
            c.uni.uCell.value.set(1, 1);
        }
        c.uni.uGlyph.value = c.glyph;
        c.legend = legend;
    }

    function applyCapLook(c, spec) {
        const isGlass = spec.finish === 'glass';
        const isGlow = spec.finish === 'glow';
        c.finish = spec.finish;
        c.color = spec.color;
        c.ink = spec.ink;
        c.mat.color.set(spec.color);
        c.mat.roughness = isGlass ? 0.14 : isGlow ? 0.55 : 0.38;
        c.mat.clearcoat = isGlass ? 1 : isGlow ? 0.2 : 0.55;
        c.mat.clearcoatRoughness = isGlass ? 0.04 : 0.18;
        c.mat.envMapIntensity = isGlass ? 0.55 : isGlow ? 0.12 : 0.35;
        c.mat.transparent = isGlass;
        c.mat.opacity = isGlass ? 0.68 : 1;
        c.mat.needsUpdate = true;
        c.uni.uInk.value.set(spec.ink);
        c.inner.forEach((m) => { m.visible = isGlass; });
        if (c.lamp) c.lamp.visible = isGlass;
        setLegend(c, spec.legend);
    }

    function addInnerStem(c) {
        // Saturated violet cross-stem inside the translucent purple NCR cap (matching Image 2)
        const stemMat = new THREE.MeshPhysicalMaterial({ color: 0x4509b8, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.05 });
        const shellMat = new THREE.MeshPhysicalMaterial({ color: 0x5b0ee0, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.05 });
        const housingMat = new THREE.MeshStandardMaterial({ color: 0x360796, roughness: 0.35 });
        const shell = new THREE.Mesh(innerGeo, shellMat);
        const tube = new THREE.Mesh(tubeGeo, stemMat);
        tube.material.side = THREE.DoubleSide;
        const rim = new THREE.Mesh(rimGeo, stemMat);
        const slotA = new THREE.Mesh(slotGeo, stemMat);
        const slotB = new THREE.Mesh(slotGeo, stemMat);
        slotB.rotation.y = Math.PI / 2;
        const ribs = [0, 1, 2, 3].map((q) => {
            const r = new THREE.Mesh(ribGeo, stemMat);
            r.rotation.y = (q * Math.PI) / 2;
            return r;
        });
        const housing = new THREE.Mesh(housingGeo, housingMat);
        housing.position.y = -0.14;
        const lamp = new THREE.PointLight(0x7c1fff, 0.75, 0.95, 2);
        lamp.position.set(0.18, CAP_H * 0.9, -0.18);
        c.inner = [shell, tube, rim, slotA, slotB, ...ribs, housing];
        c.innerMats = [stemMat, shellMat, housingMat];
        c.lamp = lamp;
        c.inner.forEach((m) => c.mesh.add(m));
        c.mesh.add(lamp);
    }

    CITY_KEYS.forEach((k, i) => {
        const uni = {
            uGlyph: { value: blankGlyph },
            uGrid: { value: new THREE.Vector2() },
            uCell: { value: new THREE.Vector2(1, 1) },
            uInk: { value: new THREE.Color(k.ink) },
            uInkGlow: { value: 0 },
            uGlowCol: { value: new THREE.Color(0, 0, 0) },
            uNbrUp: { value: new THREE.Color(0, 0, 0) },
            uNbrDown: { value: new THREE.Color(0, 0, 0) },
            uNbrLeft: { value: new THREE.Color(0, 0, 0) },
            uNbrRight: { value: new THREE.Color(0, 0, 0) },
            uSink: { value: 0 },
            uCapH: { value: CAP_H },
            uGrain: { value: 0 },
        };
        const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(k.color) });
        hookCap(mat, uni);
        const mesh = new THREE.Mesh(capGeo, mat);
        mesh.rotation.x = Math.PI / 2;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.index = i;
        const group = new THREE.Group();
        group.add(mesh);
        stack.add(group);
        const c = { group, mesh, mat, uni, glyph: blankGlyph, legend: '', inner: [], innerMats: [], lamp: null, finish: k.finish, color: k.color, ink: k.ink };
        if (k.finish === 'glass') addInnerStem(c);
        applyCapLook(c, k);
        caps.push(c);
        meshes.push(mesh);
    });

    function triggerKeyTurn(idx) {
        if (idx < 0 || idx >= 4) return;
        isSmiley[idx] = !isSmiley[idx];
        flipAnim[idx] = 0;
        flipSwapped[idx] = false;
        hopV[idx] += 18;
        pressVel[idx] += 9;
    }

    let W = 1;
    let H = 1;
    function resize() {
        const r = root.getBoundingClientRect();
        W = Math.max(1, Math.round(root.clientWidth || r.width));
        H = Math.max(1, Math.round(root.clientHeight || r.height));
        let dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (W * H * dpr * dpr > MAX_PIXELS) dpr = Math.sqrt(MAX_PIXELS / (W * H));
        renderer.setPixelRatio(dpr);
        renderer.setSize(W, H, false);
        camera.aspect = W / H;
    }
    const ro = new ResizeObserver(resize);
    ro.observe(root);
    resize();

    const pt = { cx: 0, cy: 0, u: 0.5, v: 0.5, over: false, down: false, moved: false, tapped: false };
    const onMove = (e) => {
        pt.cx = e.clientX;
        pt.cy = e.clientY;
        pt.over = true;
        pt.moved = true;
    };
    const onDown = (e) => {
        onMove(e);
        pt.down = true;
        pt.tapped = true;
    };
    const onUp = (e) => {
        pt.down = false;
        if (e.pointerType === 'touch') pt.over = false;
        pt.moved = true;
    };
    const onLeave = () => {
        pt.over = false;
        pt.down = false;
        pt.moved = true;
    };
    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerdown', onDown);
    root.addEventListener('pointerup', onUp);
    root.addEventListener('pointercancel', onLeave);
    root.addEventListener('pointerleave', onLeave);

    let visible = true;
    const io = new IntersectionObserver((es) => {
        visible = es.some((e) => e.isIntersecting);
    });
    io.observe(root);

    const rise = new Float32Array(4);
    const riseV = new Float32Array(4);
    const pressPos = new Float32Array(4);
    const pressVel = new Float32Array(4);
    const flare = new Float32Array(4);
    const hop = new Float32Array(4);
    const hopV = new Float32Array(4);
    const wob = new Float32Array(4);
    const wobV = new Float32Array(4);
    const colLin = Array.from({ length: 4 }, (_, i) => new THREE.Color(CITY_KEYS[i].color));
    const spill = new Float32Array(4);
    const jitter = [0, 0.036, -0.02, 0.04];

    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const aim = new THREE.Vector3();
    const glintAt = new THREE.Vector3(0, 0, CAP_H + 0.9);
    const glintGoal = new THREE.Vector3(0, 0, CAP_H + 0.9);
    let glintK = 0;
    let leanX = 0;
    let leanY = 0;
    let typeClock = 0;
    let hover = -1;
    let elapsed = 0;
    let last = -1;
    let disposed = false;
    let raf = 0;

    function frame(now) {
        if (disposed) return;
        raf = requestAnimationFrame(frame);
        const dt = last < 0 ? 0 : Math.min(0.05, (now - last) / 1000);
        last = now;
        if (!visible || document.hidden) return;
        elapsed += dt;

        const sdt = dt / 2;
        for (let i = 0; i < 4; i++) {
            const startDelay = 0.12 + i * STAGGER;
            if (elapsed >= startDelay) {
                if (rise[i] < 0.999 || Math.abs(riseV[i]) > 0.001) {
                    for (let s = 0; s < 2; s++) {
                        const a = 260 * (1 - rise[i]) - 19 * riseV[i];
                        riseV[i] += a * sdt;
                        rise[i] += riseV[i] * sdt;
                    }
                } else {
                    rise[i] = 1;
                    riseV[i] = 0;
                }
            }
        }

        if (pt.moved) {
            pt.moved = false;
            const r = root.getBoundingClientRect();
            pt.u = clamp((pt.cx - r.left) / Math.max(1, r.width), -0.2, 1.2);
            pt.v = clamp((pt.cy - r.top) / Math.max(1, r.height), -0.2, 1.2);
        }

        const par = 0.42;
        const kl = 1 - Math.exp(-dt * 4);
        const leanTY = pt.over ? (pt.u - 0.5) * 2 * par * 10 * DEG : 0;
        const leanTX = pt.over ? (pt.v - 0.5) * 2 * par * 10 * DEG : 0;
        leanY += (leanTY - leanY) * kl;
        leanX += (leanTX - leanX) * kl;

        const aspect = W / H;
        const bw = 2 - gap;
        const bh = 2 - gap;
        const halfH = Math.max(bh / (2 * FILL), bw / (2 * FILL * aspect));
        const dist = halfH / Math.tan((10 * DEG) / 2) / 0.84;
        aim.set(0, 0, CAP_H * 0.55);
        camera.fov = 10;
        camera.updateProjectionMatrix();
        camera.position.set(
            aim.x + Math.sin(leanY) * Math.cos(leanX) * dist,
            aim.y - Math.sin(leanX) * dist,
            aim.z + Math.cos(leanY) * Math.cos(leanX) * dist
        );
        camera.lookAt(aim);
        camera.updateMatrixWorld();

        const lt = 60 * DEG;
        const lh = 36 * DEG;
        key.position.set(Math.cos(lh) * Math.cos(lt), Math.cos(lh) * Math.sin(lt), Math.sin(lh)).multiplyScalar(18);
        key.target.position.set(0, 0, 0);
        const sc2 = key.shadow.camera;
        if (sc2.right !== 2.6) {
            sc2.left = -2.6;
            sc2.right = 2.6;
            sc2.top = 2.6;
            sc2.bottom = -2.6;
            sc2.near = 1;
            sc2.far = 40;
            sc2.updateProjectionMatrix();
        }

        hover = -1;
        if (pt.over && pt.u >= 0 && pt.u <= 1 && pt.v >= 0 && pt.v <= 1) {
            ndc.set(pt.u * 2 - 1, 1 - pt.v * 2);
            ray.setFromCamera(ndc, camera);
            const hit = ray.intersectObjects(meshes, false)[0];
            if (hit) hover = hit.object.userData.index;
            const d = ray.ray.direction;
            const o = ray.ray.origin;
            if (Math.abs(d.z) > 1e-4) {
                const t = (CAP_H - o.z) / d.z;
                glintGoal.set(o.x + d.x * t, o.y + d.y * t, CAP_H + 0.9);
            }
        }

        if (pt.tapped) {
            pt.tapped = false;
            if (hover >= 0 && hover < 4) {
                triggerKeyTurn(hover);
            }
        }

        const cycle = TYPE_LEAD + 4 * TYPE_BEAT + TYPE_REST;
        typeClock = (typeClock + dt) % cycle;

        const sunk = 0.65 * PRESS_TRAVEL;
        for (let i = 0; i < 4; i++) {
            // Advance independent 3D flip/turn animation & swap cap at edge-on midpoint
            let flipAngleY = 0;
            if (flipAnim[i] >= 0) {
                flipAnim[i] += dt / 0.44;
                if (flipAnim[i] >= 0.5 && !flipSwapped[i]) {
                    flipSwapped[i] = true;
                    applyCapLook(caps[i], isSmiley[i] ? SMILEY_KEY : CITY_KEYS[i]);
                }
                if (flipAnim[i] >= 1) {
                    flipAnim[i] = -1;
                    flipAngleY = 0;
                } else {
                    const e = flipAnim[i] < 0.5
                        ? 2 * flipAnim[i] * flipAnim[i]
                        : 1 - Math.pow(-2 * flipAnim[i] + 2, 2) / 2;
                    flipAngleY = e * Math.PI * 2;
                }
            }

            const tk = TYPE_LEAD + i * TYPE_BEAT + jitter[i];
            const auto = elapsed > 0.9 && typeClock >= tk && typeClock < tk + TYPE_HOLD ? 1 : 0;
            const target = Math.max(i === hover ? (pt.down ? 1 : 0.34) : 0, auto);
            for (let s = 0; s < 2; s++) {
                pressVel[i] += (1100 * (target - pressPos[i]) - 34 * pressVel[i]) * sdt;
                pressPos[i] += pressVel[i] * sdt;
                hopV[i] += (-620 * hop[i] - 22 * hopV[i]) * sdt;
                hop[i] += hopV[i] * sdt;
                wobV[i] += (-520 * wob[i] - 11 * wobV[i]) * sdt;
                wob[i] += wobV[i] * sdt;
            }
            if (Math.abs(target - pressPos[i]) < 1e-3 && Math.abs(pressVel[i]) < 1e-2) {
                pressPos[i] = target;
                pressVel[i] = 0;
            }
            const ft = target > 0.85 ? 1 : 0;
            flare[i] += (ft - flare[i]) * (1 - Math.exp(-dt * (ft ? 16 : 3.5)));

            const c = caps[i];
            const r = clamp(rise[i], 0, 1.35);
            const x = (i % 2) - 0.5;
            const y = 0.5 - Math.floor(i / 2);
            const [sx, sy] = SCATTER[i];
            c.group.position.set(x, y, (1 - r) * dist * DROP_SHARE * 0.45 - pressPos[i] * sunk + hop[i] * 0.14);
            const spinZ = (1 - Math.min(r, 1)) * DROP_SPIN * (i % 2 ? -1 : 1) + wob[i] * MOOD_WOBBLE;
            c.group.rotation.set(sy * DEG, sx * DEG + flipAngleY, spinZ * DEG, 'YXZ');
            const grow = clamp(r * 2.5);
            const depth = pressPos[i] * (sunk / PRESS_TRAVEL);
            c.group.scale.setScalar(
                Math.max(1e-3, (1 - Math.pow(1 - grow, 3)) * (1 - PRESS_SHRINK * depth) * (1 + MOOD_HOP * hop[i]))
            );
            c.group.visible = r > 0.002;

            colLin[i].set(c.color);
            c.uni.uInkGlow.value = c.finish === 'glass' ? 0.95 : 0;
            c.uni.uGrain.value = c.finish === 'glass' ? 0 : c.finish === 'glow' ? GRAIN_AMP * 0.3 : GRAIN_AMP;
            const glowK = c.finish === 'glow' ? 0.16 + 0.16 * flare[i] : 0;
            c.uni.uGlowCol.value.copy(colLin[i]).multiplyScalar(glowK);
            c.uni.uSink.value = clamp(depth * SINK_SHADE, 0, 0.55);
            spill[i] = c.finish === 'glow' ? 0.22 + 0.5 * glowK : c.finish === 'glass' ? 0.34 : 0.02;
        }

        glintAt.lerp(glintGoal, 1 - Math.exp(-dt * 20));
        glintK += ((pt.over ? 1 : 0) - glintK) * (1 - Math.exp(-dt * 8));
        glint.position.copy(glintAt);
        glint.intensity = 1.6 * glintK;

        const at = (cc, rr) => (cc >= 0 && cc < 2 && rr >= 0 && rr < 2 ? rr * 2 + cc : -1);
        const tint = (out, j) => {
            if (j < 0) out.setRGB(0, 0, 0);
            else out.copy(colLin[j]).multiplyScalar(spill[j]);
        };
        for (let i = 0; i < 4; i++) {
            const u = caps[i].uni;
            const cc = i % 2;
            const rr = Math.floor(i / 2);
            tint(u.uNbrUp.value, at(cc, rr - 1));
            tint(u.uNbrDown.value, at(cc, rr + 1));
            tint(u.uNbrLeft.value, at(cc - 1, rr));
            tint(u.uNbrRight.value, at(cc + 1, rr));
        }

        renderer.shadowMap.needsUpdate = true;
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        renderer.render(scene, camera);
    }

    raf = requestAnimationFrame(frame);

    return {
        flipKey(idx) {
            triggerKeyTurn(idx);
        },
        destroy() {
            disposed = true;
            cancelAnimationFrame(raf);
            ro.disconnect();
            io.disconnect();
            root.removeEventListener('pointermove', onMove);
            root.removeEventListener('pointerdown', onDown);
            root.removeEventListener('pointerup', onUp);
            root.removeEventListener('pointercancel', onLeave);
            root.removeEventListener('pointerleave', onLeave);
            caps.forEach((c) => {
                c.mat.dispose();
                if (c.glyph && c.glyph !== blankGlyph) c.glyph.dispose();
                c.innerMats.forEach((m) => m.dispose());
            });
            blankGlyph.dispose();
            [capGeo, innerGeo, housingGeo, tubeGeo, rimGeo, slotGeo, ribGeo].forEach((g) => g.dispose());
            env.dispose();
            renderer.dispose();
            canvas.remove();
        },
    };
}
