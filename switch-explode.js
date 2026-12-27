/**
 * Realistic Explodable & 360° Rotatable 3D Mechanical "esc." Keycap Switch (Three.js)
 * Closely matches the pre-exploded BerylCap glossy glass keycap with iridescent
 * orange / magenta / blue studio rim reflections, sculpted rounded-bevel geometry,
 * and clean SVG leader-line callout labels for all 8 internal components.
 */
import * as THREE from 'three';

function makeRoundedFrustumGeo(bottomHalf, topHalf, height, cornerR, segs = 28) {
    const verts = [];
    const indices = [];
    const rings = 10;

    function roundedSquarePt(u, half, r) {
        const cr = Math.min(r, half * 0.92);
        const ang = u * Math.PI * 2;
        const dx = Math.cos(ang);
        const dz = Math.sin(ang);
        const qx = Math.sign(dx) * Math.max(0, half - cr);
        const qz = Math.sign(dz) * Math.max(0, half - cr);
        // Superellipse-blended smooth corner profile for crisp beveled glass look
        const p = 6;
        const denom = Math.pow(Math.pow(Math.abs(dx), p) + Math.pow(Math.abs(dz), p), 1 / p) || 1;
        const px = (dx / denom) * half;
        const pz = (dz / denom) * half;
        const clampedX = Math.max(-half, Math.min(half, px));
        const clampedZ = Math.max(-half, Math.min(half, pz));
        // Subtle spherical round near corners
        const rx = qx + Math.cos(ang) * cr;
        const rz = qz + Math.sin(ang) * cr;
        return [clampedX * 0.72 + rx * 0.28, clampedZ * 0.72 + rz * 0.28];
    }

    for (let r = 0; r <= rings; r++) {
        const v = r / rings;
        // Soft lip bevel at top and bottom
        let y = (v - 0.5) * height;
        let half = bottomHalf + (topHalf - bottomHalf) * v;
        let cr = cornerR * (1 - 0.22 * v);
        if (v > 0.88) {
            const bt = (v - 0.88) / 0.12;
            half -= bt * bt * 0.085;
            y -= bt * bt * 0.025;
        } else if (v < 0.08) {
            const bb = (0.08 - v) / 0.08;
            half -= bb * bb * 0.04;
        }
        for (let s = 0; s <= segs; s++) {
            const u = s / segs;
            const [x, z] = roundedSquarePt(u, half, cr);
            verts.push(x, y, z);
        }
    }

    const row = segs + 1;
    for (let r = 0; r < rings; r++) {
        for (let s = 0; s < segs; s++) {
            const a = r * row + s;
            const b = a + 1;
            const c = a + row;
            const d = c + 1;
            indices.push(a, c, b, b, c, d);
        }
    }

    // Cap top center
    const topCenterIdx = verts.length / 3;
    verts.push(0, height * 0.5 - 0.06, 0);
    const topStart = rings * row;
    for (let s = 0; s < segs; s++) {
        indices.push(topCenterIdx, topStart + s, topStart + s + 1);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

function makeEscCapTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const g = c.getContext('2d');
    if (!g) return null;

    g.fillStyle = '#07070c';
    g.fillRect(0, 0, 512, 512);

    // Rich spectral studio softboxes matching BerylCap
    const gOrange = g.createRadialGradient(85, 110, 12, 85, 110, 290);
    gOrange.addColorStop(0, 'rgba(255,98,38,0.88)');
    gOrange.addColorStop(0.5, 'rgba(255,63,168,0.28)');
    gOrange.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gOrange;
    g.fillRect(0, 0, 512, 512);

    const gBlue = g.createRadialGradient(420, 390, 16, 420, 390, 310);
    gBlue.addColorStop(0, 'rgba(58,91,255,0.85)');
    gBlue.addColorStop(0.5, 'rgba(56,189,248,0.32)');
    gBlue.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gBlue;
    g.fillRect(0, 0, 512, 512);

    const gPink = g.createRadialGradient(410, 95, 10, 410, 95, 220);
    gPink.addColorStop(0, 'rgba(255,63,168,0.68)');
    gPink.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gPink;
    g.fillRect(0, 0, 512, 512);

    // Deep glossy center dish
    const gDish = g.createRadialGradient(256, 256, 30, 256, 256, 220);
    gDish.addColorStop(0, 'rgba(6,6,10,0.86)');
    gDish.addColorStop(0.7, 'rgba(6,6,10,0.52)');
    gDish.addColorStop(1, 'rgba(6,6,10,0)');
    g.fillStyle = gDish;
    g.fillRect(0, 0, 512, 512);

    // Crisp glass rim bevel highlight
    g.strokeStyle = 'rgba(255,255,255,0.62)';
    g.lineWidth = 8;
    g.beginPath();
    g.roundRect(18, 18, 476, 476, 72);
    g.stroke();

    // Subtle crisp inner streak
    g.strokeStyle = 'rgba(255,255,255,0.22)';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(38, 38, 436, 436, 56);
    g.stroke();

    g.fillStyle = '#ffffff';
    g.shadowColor = 'rgba(255,255,255,0.35)';
    g.shadowBlur = 12;
    g.font = '700 112px "Space Grotesk", "Segoe UI", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('esc.', 256, 260);
    g.shadowBlur = 0;

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
}

function makePCBTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const g = c.getContext('2d');
    if (!g) return null;

    g.fillStyle = '#0c0d11';
    g.fillRect(0, 0, 512, 512);

    g.strokeStyle = '#e5b84b';
    g.lineWidth = 14;
    g.beginPath();
    g.roundRect(12, 12, 488, 488, 34);
    g.stroke();

    g.strokeStyle = 'rgba(229,184,75,0.65)';
    g.lineWidth = 4;
    [
        [[110, 110], [200, 110], [220, 140], [220, 220]],
        [[402, 110], [320, 110], [292, 140], [292, 220]],
        [[110, 402], [190, 402], [220, 360], [220, 290]],
        [[402, 402], [320, 402], [292, 360], [292, 290]],
    ].forEach((pts) => {
        g.beginPath();
        pts.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
        g.stroke();
    });

    [[110, 110], [402, 110], [110, 402], [402, 402], [156, 256], [356, 256]].forEach(([x, y]) => {
        g.fillStyle = '#f0c05a';
        g.beginPath();
        g.arc(x, y, 22, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#0c0d11';
        g.beginPath();
        g.arc(x, y, 10, 0, Math.PI * 2);
        g.fill();
    });

    const glow = g.createRadialGradient(256, 256, 22, 256, 256, 86);
    glow.addColorStop(0, 'rgba(255,212,120,0.95)');
    glow.addColorStop(0.55, 'rgba(255,140,60,0.28)');
    glow.addColorStop(1, 'rgba(255,140,60,0)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(256, 256, 86, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = '#181a20';
    g.beginPath();
    g.arc(256, 256, 36, 0, Math.PI * 2);
    g.fill();

    return new THREE.CanvasTexture(c);
}

const CALLOUT_DEFS = [
    { label: 'Keycap', sub: '( ABS / PBT )', side: 'left', slot: 0, anchor: [-1.18, 0.0, 0.0] },
    { label: 'Stem', sub: '( Cross-mount )', side: 'right', slot: 0, anchor: [0.42, 0.25, 0.0] },
    { label: 'Switch Housing (Top)', sub: '( Holds the mechanism )', side: 'left', slot: 1, anchor: [-1.08, -0.02, 0.0] },
    { label: 'Spring', sub: '( Returns the key to position )', side: 'right', slot: 1, anchor: [0.34, 0.05, 0.0] },
    { label: 'Actuator', sub: '( Transfers the press )', side: 'left', slot: 2, anchor: [-0.62, 0.0, 0.0] },
    { label: 'Contact Leaves', sub: '( Registers the keystroke )', side: 'right', slot: 2, anchor: [0.72, 0.05, 0.0] },
    { label: 'Switch Housing (Bottom)', sub: '( Base & alignment )', side: 'left', slot: 3, anchor: [-1.06, -0.05, 0.0] },
    { label: 'PCB', sub: '( Receives the signal )', side: 'right', slot: 3, anchor: [1.12, 0.02, 0.0] },
];

export function mountSwitchExplode(container, { onAssembled } = {}) {
    if (!container) return null;

    const scene = new THREE.Scene();
    const width = Math.max(1, container.clientWidth || 860);
    const height = Math.max(1, container.clientHeight || 440);
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    camera.position.set(0, 0.55, 13.0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.32;
    renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;z-index:1;';
    container.appendChild(renderer.domElement);

    // SVG leader-line overlay + HTML pill callout labels (exact match to reference)
    const svgNS = 'http://www.w3.org/2000/svg';
    const calloutSvg = document.createElementNS(svgNS, 'svg');
    calloutSvg.setAttribute('class', 'switch-callout-svg');
    container.appendChild(calloutSvg);

    const calloutLayer = document.createElement('div');
    calloutLayer.className = 'switch-callout-layer';
    container.appendChild(calloutLayer);

    const calloutNodes = CALLOUT_DEFS.map((def) => {
        const line = document.createElementNS(svgNS, 'polyline');
        line.setAttribute('fill', 'none');
        line.setAttribute('stroke-width', '1.25');
        line.setAttribute('stroke-linecap', 'round');
        line.setAttribute('stroke-linejoin', 'round');
        calloutSvg.appendChild(line);

        const dot = document.createElementNS(svgNS, 'circle');
        dot.setAttribute('r', '3.2');
        calloutSvg.appendChild(dot);

        const item = document.createElement('div');
        item.className = def.side === 'left' ? 'switch-callout-item is-left' : 'switch-callout-item';
        item.innerHTML = `<span class="switch-callout-pill">${def.label}</span><span class="switch-callout-sub">${def.sub}</span>`;
        calloutLayer.appendChild(item);

        return { def, line, dot, item };
    });

    // Rich BerylCap-matched studio lighting
    scene.add(new THREE.AmbientLight(0xe4e4f2, 0.72));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.35);
    keyLight.position.set(4, 10, 8);
    scene.add(keyLight);

    const rimTop = new THREE.DirectionalLight(0xf4f4ff, 1.45);
    rimTop.position.set(-4, 6, -5);
    scene.add(rimTop);

    const orangeLight = new THREE.PointLight(0xff5a2a, 4.6, 22);
    orangeLight.position.set(-5.2, 3.4, 3.8);
    scene.add(orangeLight);

    const magentaLight = new THREE.PointLight(0xff3fa8, 3.8, 22);
    magentaLight.position.set(4.5, 4.2, 2.8);
    scene.add(magentaLight);

    const blueLight = new THREE.PointLight(0x3a5bff, 4.4, 22);
    blueLight.position.set(2.8, -2.5, 4.6);
    scene.add(blueLight);

    const root = new THREE.Group();
    scene.add(root);

    // 1. Keycap — sculpted rounded frustum dark glossy glass matching BerylCap
    const capGroup = new THREE.Group();
    const capBodyGeo = makeRoundedFrustumGeo(1.18, 0.90, 1.12, 0.24, 36);
    const capMat = new THREE.MeshPhysicalMaterial({
        color: 0x0d0e14,
        metalness: 0.62,
        roughness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        reflectivity: 1.0,
    });
    capGroup.add(new THREE.Mesh(capBodyGeo, capMat));

    // Iridescent specular rim wireframe edge
    const capTopGeo = new THREE.PlaneGeometry(1.48, 1.48);
    capTopGeo.rotateX(-Math.PI / 2);
    const capTopMat = new THREE.MeshPhysicalMaterial({
        map: makeEscCapTexture(),
        roughness: 0.09,
        metalness: 0.35,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
    });
    const capTop = new THREE.Mesh(capTopGeo, capTopMat);
    capTop.position.y = 0.562;
    capGroup.add(capTop);
    root.add(capGroup);

    // 2. Stem (frosted luminous cross-mount)
    const stemGroup = new THREE.Group();
    const stemMat = new THREE.MeshPhysicalMaterial({
        color: 0xf4f3fc,
        roughness: 0.24,
        metalness: 0.05,
        clearcoat: 0.7,
        transparent: true,
        opacity: 0.92,
    });
    const stemBase = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.44, 0.72), stemMat);
    const armX = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.16), stemMat);
    armX.position.y = 0.36;
    const armZ = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.56), stemMat);
    armZ.position.y = 0.36;
    stemGroup.add(stemBase, armX, armZ);
    root.add(stemGroup);

    // 3. Top Switch Housing (clear polycarbonate translucent shell + corner clips)
    const topHousingGroup = new THREE.Group();
    const clearMat = new THREE.MeshPhysicalMaterial({
        color: 0xe6efff,
        roughness: 0.06,
        metalness: 0.1,
        transparent: true,
        opacity: 0.36,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
    });
    const thGeo = makeRoundedFrustumGeo(1.12, 0.88, 0.72, 0.16, 28);
    topHousingGroup.add(new THREE.Mesh(thGeo, clearMat));
    const thEdges = new THREE.LineSegments(
        new THREE.EdgesGeometry(thGeo, 18),
        new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 })
    );
    topHousingGroup.add(thEdges);
    const clipGeo = new THREE.BoxGeometry(0.18, 0.36, 0.12);
    [[-0.78, -0.34, 1.02], [0.78, -0.34, 1.02], [-0.78, -0.34, -1.02], [0.78, -0.34, -1.02]].forEach(([x, y, z]) => {
        const clip = new THREE.Mesh(clipGeo, clearMat);
        clip.position.set(x, y, z);
        topHousingGroup.add(clip);
    });
    root.add(topHousingGroup);

    // 4. Helical Coil Spring (8-turn polished chrome)
    const springPoints = [];
    const turns = 8;
    const segs = 108;
    for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const ang = t * turns * Math.PI * 2;
        springPoints.push(new THREE.Vector3(Math.cos(ang) * 0.31, (t - 0.5) * 1.18, Math.sin(ang) * 0.31));
    }
    const springGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(springPoints), 110, 0.042, 10, false);
    const springMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.96, roughness: 0.12 });
    const springMesh = new THREE.Mesh(springGeo, springMat);
    root.add(springMesh);

    // 5. Actuator (sculpted cream/ivory slider block with rails)
    const actuatorGroup = new THREE.Group();
    const actMat = new THREE.MeshStandardMaterial({ color: 0xf0e4d2, roughness: 0.48, metalness: 0.04 });
    actuatorGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.44, 0.66), actMat));
    [[-0.52, 0.02, 0], [0.52, 0.02, 0]].forEach(([x, y, z]) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.56, 0.32), actMat);
        rail.position.set(x, y, z);
        actuatorGroup.add(rail);
    });
    const actNose = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.92), actMat);
    actNose.position.y = -0.06;
    actuatorGroup.add(actNose);
    root.add(actuatorGroup);

    // 6. Gold Contact Leaves (sculpted L-plates)
    const leavesGroup = new THREE.Group();
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf0c05a, metalness: 0.96, roughness: 0.16 });
    const makeLeaf = (side) => {
        const gLeaf = new THREE.Group();
        const plate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.56, 0.56), goldMat);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.56), goldMat);
        foot.position.set(side * -0.1, -0.24, 0);
        gLeaf.add(plate, foot);
        gLeaf.position.set(side * 0.66, 0, 0.06);
        gLeaf.rotation.z = side * 0.12;
        return gLeaf;
    };
    leavesGroup.add(makeLeaf(-1), makeLeaf(1));
    root.add(leavesGroup);

    // 7. Bottom Switch Housing (dark matte shell with walls)
    const bottomHousingGroup = new THREE.Group();
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x18181f, roughness: 0.36, metalness: 0.32 });
    bottomHousingGroup.add(new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.56, 2.08), darkMat));
    bottomHousingGroup.add(
        new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.BoxGeometry(2.1, 0.58, 2.1)),
            new THREE.LineBasicMaterial({ color: 0x9ca3af, transparent: true, opacity: 0.45 })
        )
    );
    const wellFloor = new THREE.Mesh(
        new THREE.BoxGeometry(1.74, 0.1, 1.74),
        new THREE.MeshStandardMaterial({ color: 0x0b0b10, roughness: 0.6 })
    );
    wellFloor.position.y = 0.27;
    bottomHousingGroup.add(wellFloor);
    root.add(bottomHousingGroup);

    // 8. PCB Base + Gold Pads & Bottom Pins
    const pcbGroup = new THREE.Group();
    const pcbMats = [
        darkMat, darkMat,
        new THREE.MeshStandardMaterial({ map: makePCBTexture(), roughness: 0.22, metalness: 0.55 }),
        darkMat, darkMat, darkMat,
    ];
    pcbGroup.add(new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.13, 2.3), pcbMats));
    const pinGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.46, 12);
    [[-0.58, -0.29, 0.25], [0.58, -0.29, -0.25]].forEach(([x, y, z]) => {
        const pin = new THREE.Mesh(pinGeo, goldMat);
        pin.position.set(x, y, z);
        pcbGroup.add(pin);
    });
    root.add(pcbGroup);

    const PARTS = [
        { obj: capGroup, aY: 0.54, eY: 3.35 },
        { obj: stemGroup, aY: 0.34, eY: 2.22 },
        { obj: topHousingGroup, aY: 0.16, eY: 1.32 },
        { obj: springMesh, aY: -0.04, eY: 0.32, aSY: 0.52, eSY: 1.35 },
        { obj: actuatorGroup, aY: -0.14, eY: -0.74 },
        { obj: leavesGroup, aY: -0.24, eY: -1.48 },
        { obj: bottomHousingGroup, aY: -0.35, eY: -2.26 },
        { obj: pcbGroup, aY: -0.70, eY: -3.28 },
    ];

    let explodeT = 0;
    let explodeTarget = 0;
    let active = false;
    let notifiedAssembled = true;

    let rotY = -0.58;
    let rotX = 0.40;
    let velY = 0;
    let velX = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let movedDist = 0;

    const projVec = new THREE.Vector3();

    function updateCallouts() {
        const w = container.clientWidth || 760;
        const h = container.clientHeight || 440;
        const showAlpha = Math.max(0, Math.min(1, (explodeT - 0.15) / 0.65));
        const isLight = document.body.classList.contains('light-mode');
        const strokeColor = isLight ? 'rgba(20,20,20,0.52)' : 'rgba(255,255,255,0.48)';
        const dotColor = isLight ? '#171717' : '#d4d4d4';

        calloutSvg.setAttribute('viewBox', `0 0 ${w} ${h}`);
        calloutSvg.style.opacity = showAlpha.toFixed(3);
        calloutLayer.style.opacity = showAlpha.toFixed(3);

        if (showAlpha <= 0.01 || w < 260) {
            calloutSvg.style.opacity = '0';
            calloutLayer.style.opacity = '0';
            return;
        }

        const isNarrow = w < 560;
        const leftLabelX = Math.round(w * (isNarrow ? 0.275 : 0.28));
        const rightLabelX = Math.round(w * (isNarrow ? 0.725 : 0.72));
        const topPad = Math.max(36, h * (isNarrow ? 0.14 : 0.13));
        const botPad = Math.max(36, h * (isNarrow ? 0.14 : 0.13));
        const span = Math.max(120, h - topPad - botPad);

        PARTS.forEach((p, idx) => {
            const node = calloutNodes[idx];
            const def = node.def;
            projVec.set(def.anchor[0], def.anchor[1], def.anchor[2]);
            p.obj.localToWorld(projVec);
            projVec.project(camera);

            const sx = (projVec.x * 0.5 + 0.5) * w;
            const sy = (-projVec.y * 0.5 + 0.5) * h;

            if (def.side === 'left') {
                const ly = topPad + (def.slot / 3) * span;
                const elbowX = Math.max(leftLabelX + (isNarrow ? 10 : 22), Math.min(sx - 10, w * 0.36));
                node.line.setAttribute('points', `${sx.toFixed(1)},${sy.toFixed(1)} ${elbowX.toFixed(1)},${ly.toFixed(1)} ${(leftLabelX + 6).toFixed(1)},${ly.toFixed(1)}`);
                node.item.style.left = `${leftLabelX}px`;
                node.item.style.top = `${ly.toFixed(1)}px`;
            } else {
                const ly = topPad + ((def.slot + 0.16) / 3.16) * span;
                const elbowX = Math.min(rightLabelX - (isNarrow ? 10 : 22), Math.max(sx + 10, w * 0.64));
                node.line.setAttribute('points', `${sx.toFixed(1)},${sy.toFixed(1)} ${elbowX.toFixed(1)},${ly.toFixed(1)} ${(rightLabelX - 6).toFixed(1)},${ly.toFixed(1)}`);
                node.item.style.left = `${rightLabelX}px`;
                node.item.style.top = `${ly.toFixed(1)}px`;
            }
            node.line.setAttribute('stroke', strokeColor);
            node.dot.setAttribute('cx', sx.toFixed(1));
            node.dot.setAttribute('cy', sy.toFixed(1));
            node.dot.setAttribute('fill', dotColor);
        });
    }

    const onDown = (e) => {
        if (!active) return;
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        movedDist = 0;
        velX = 0;
        velY = 0;
        container.style.cursor = 'grabbing';
        try { container.setPointerCapture(e.pointerId); } catch (_) {}
    };
    const onMove = (e) => {
        if (!dragging || !active) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        movedDist += Math.hypot(dx, dy);
        rotY += dx * 0.011;
        rotX += dy * 0.011;
        velY = dx * 0.011;
        velX = dy * 0.011;
    };
    const onUp = (e) => {
        if (!dragging) return;
        dragging = false;
        container.style.cursor = 'grab';
        try { container.releasePointerCapture(e.pointerId); } catch (_) {}
        if (movedDist < 12) {
            setExploded(explodeTarget === 0);
        }
    };

    container.addEventListener('pointerdown', onDown);
    container.addEventListener('pointermove', onMove);
    container.addEventListener('pointerup', onUp);
    container.addEventListener('pointercancel', onUp);

    const resize = () => {
        const w = Math.max(1, container.clientWidth || 860);
        const h = Math.max(1, container.clientHeight || 440);
        camera.aspect = w / h;
        camera.position.x = 0;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let raf = 0;
    let disposed = false;

    const animate = () => {
        if (disposed) return;
        raf = requestAnimationFrame(animate);
        if (!active && explodeT < 0.005) return;

        explodeT += (explodeTarget - explodeT) * 0.16;
        if (Math.abs(explodeTarget - explodeT) < 0.008) explodeT = explodeTarget;

        const isMobileStage = (container.clientWidth || 860) < 560;
        const targetZ = (isMobileStage ? 11.4 : 9.4) + explodeT * (isMobileStage ? 6.2 : 4.5);
        camera.position.z += (targetZ - camera.position.z) * 0.12;

        if (!dragging) {
            rotY += velY;
            rotX += velX;
            velY *= 0.92;
            velX *= 0.92;
            if (explodeTarget === 1 && Math.abs(velY) < 0.0005) {
                rotY += 0.0022;
            }
        }
        root.rotation.y = rotY;
        root.rotation.x = rotX;

        PARTS.forEach((p) => {
            p.obj.position.y = p.aY + (p.eY - p.aY) * explodeT;
            if (p.aSY !== undefined) {
                p.obj.scale.y = p.aSY + (p.eSY - p.aSY) * explodeT;
            }
        });

        root.updateMatrixWorld(true);
        renderer.render(scene, camera);
        updateCallouts();

        if (explodeTarget === 0 && explodeT <= 0.04 && !notifiedAssembled) {
            notifiedAssembled = true;
            explodeT = 0;
            active = false;
            container.style.opacity = '0';
            container.style.pointerEvents = 'none';
            calloutSvg.style.opacity = '0';
            calloutLayer.style.opacity = '0';
            onAssembled?.();
        }
    };
    animate();

    function setExploded(flag, immediate = false) {
        if (flag) {
            active = true;
            notifiedAssembled = false;
            explodeTarget = 1;
            container.style.opacity = '1';
            container.style.pointerEvents = 'auto';
            container.style.cursor = 'grab';
            resize();
        } else {
            explodeTarget = 0;
            if (immediate) {
                explodeT = 0;
                active = false;
                notifiedAssembled = true;
                container.style.opacity = '0';
                container.style.pointerEvents = 'none';
                calloutSvg.style.opacity = '0';
                calloutLayer.style.opacity = '0';
                onAssembled?.();
            }
        }
    }

    return {
        setExploded,
        isExploded: () => explodeTarget === 1,
        resetPose() {
            rotY = -0.58;
            rotX = 0.40;
            velX = 0;
            velY = 0;
        },
        destroy() {
            disposed = true;
            cancelAnimationFrame(raf);
            ro.disconnect();
            container.removeEventListener('pointerdown', onDown);
            container.removeEventListener('pointermove', onMove);
            container.removeEventListener('pointerup', onUp);
            container.removeEventListener('pointercancel', onUp);
            calloutSvg.remove();
            calloutLayer.remove();
            renderer.dispose();
            renderer.domElement.remove();
        },
    };
}
