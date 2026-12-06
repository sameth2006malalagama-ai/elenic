// Procedural 3D Electronic Component Builders (pure Three.js, zero DOM scene mutations)
// Upgraded high-craft procedural models: bevelled edges, bent metal leads, canvas-texture printed labels,
// varied roughness PBR materials, soft contact shadows, and floating callout metadata.
// All shared geometries, materials, and textures are pooled via sharedAssets.ts for 60fps performance.

import * as THREE from 'three';
import {
  createContactShadow,
  createRoundedBoxGeometry,
  getCanvasLabelTexture,
  getSharedGeometry,
  getSharedMaterial
} from './sharedAssets.ts';

export interface PartCalloutMeta {
  title: string;
  detail: string;
}

const BAND_COLORS = [
  0x1c1c1c, // 0 Black
  0x7f4f24, // 1 Brown
  0xd62828, // 2 Red
  0xf77f00, // 3 Orange
  0xfcbf49, // 4 Yellow
  0x2a9d8f, // 5 Green
  0x3a86ff, // 6 Blue
  0x8338ec, // 7 Violet
  0x8d99ae, // 8 Grey
  0xffffff  // 9 White
];

export function getResistorBandHex(ohms: number): [number, number, number, number] {
  const clamped = Math.max(10, Math.min(99000, Math.round(ohms)));
  const s = String(clamped);
  const d1 = parseInt(s[0], 10) || 1;
  const d2 = parseInt(s[1], 10) || 0;
  const mult = Math.max(0, Math.min(9, s.length - 2));
  return [BAND_COLORS[d1], BAND_COLORS[d2], BAND_COLORS[mult], 0xd4af37];
}

function getTinnedLeadMat(): THREE.MeshStandardMaterial {
  return getSharedMaterial('part-tinned-lead', () =>
    new THREE.MeshStandardMaterial({ color: 0xdce2ea, roughness: 0.2, metalness: 0.88 })
  );
}

function getBrushedSteelMat(): THREE.MeshStandardMaterial {
  return getSharedMaterial('part-brushed-steel', () =>
    new THREE.MeshStandardMaterial({ color: 0xb7c0cc, roughness: 0.28, metalness: 0.84 })
  );
}

function getBrassMat(): THREE.MeshStandardMaterial {
  return getSharedMaterial('part-brass-pbr', () =>
    new THREE.MeshStandardMaterial({ color: 0xe4bd5b, roughness: 0.24, metalness: 0.82 })
  );
}

function getCopperMat(): THREE.MeshStandardMaterial {
  return getSharedMaterial('part-copper-pbr', () =>
    new THREE.MeshStandardMaterial({ color: 0xc97b4b, roughness: 0.28, metalness: 0.84 })
  );
}

function getBentLeadGeo(key: string, points: [number, number, number][], radius = 0.048): THREE.BufferGeometry {
  return getSharedGeometry(`lead:${key}`, () => {
    const curve = new THREE.CatmullRomCurve3(
      points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
      false,
      'catmullrom',
      0.15
    );
    return new THREE.TubeGeometry(curve, 16, radius, 8, false);
  });
}

// ---------------------------------------------------------------------------
// 1. 9V DC BATTERY
// ---------------------------------------------------------------------------
export function createBatteryMesh(): THREE.Group {
  const g = new THREE.Group();
  g.userData.callout = { title: '9V DC Battery', detail: 'Voltage source (+ / − snap terminals)' } as PartCalloutMeta;

  g.add(createContactShadow(1.25, 1.55));

  // Bevelled teal matte jacket
  const body = new THREE.Mesh(
    getSharedGeometry('part-bat-body-v2', () => createRoundedBoxGeometry(1.86, 1.54, 2.48, 0.14, 3)),
    getSharedMaterial('part-bat-teal-v2', () =>
      new THREE.MeshStandardMaterial({ color: 0x227c72, roughness: 0.56, metalness: 0.08 })
    )
  );
  body.position.y = 0.8;
  body.castShadow = true;
  body.receiveShadow = true;

  // Bevelled glossy amber top collar
  const cap = new THREE.Mesh(
    getSharedGeometry('part-bat-cap-v2', () => createRoundedBoxGeometry(1.9, 0.44, 2.52, 0.1, 3)),
    getSharedMaterial('part-bat-amber-v2', () =>
      new THREE.MeshStandardMaterial({ color: 0xd98a2b, roughness: 0.28, metalness: 0.12 })
    )
  );
  cap.position.y = 1.56;
  cap.castShadow = true;

  // Canvas-texture printed side label ("9V DC ALKALINE")
  const sideLabelMat = getSharedMaterial('part-bat-label-mat', () => {
    const tex = getCanvasLabelTexture('bat-9v-side', 256, 160, (ctx, w, h) => {
      ctx.fillStyle = '#1b5e57';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f4a261';
      ctx.fillRect(0, 0, w, 28);
      ctx.fillStyle = '#fffaf0';
      ctx.font = 'bold 52px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('9V DC', w / 2, 92);
      ctx.fillStyle = '#d8f3dc';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText('ALKALINE POWER', w / 2, 128);
      ctx.fillStyle = '#e05a47';
      ctx.font = 'bold 28px system-ui, sans-serif';
      ctx.fillText('+', 30, 88);
      ctx.fillStyle = '#90caf9';
      ctx.fillText('−', w - 30, 88);
    });
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.05 });
  });
  const labelGeo = getSharedGeometry('part-bat-label-plane', () => new THREE.PlaneGeometry(2.05, 1.05));
  const labelRight = new THREE.Mesh(labelGeo, sideLabelMat);
  labelRight.rotation.y = Math.PI / 2;
  labelRight.position.set(0.94, 0.78, 0);
  const labelLeft = new THREE.Mesh(labelGeo, sideLabelMat);
  labelLeft.rotation.y = -Math.PI / 2;
  labelLeft.position.set(-0.94, 0.78, 0);

  // Front (+Z) printed face label so "9V DC" is immediately readable from the default camera angle
  const frontLabelGeo = getSharedGeometry('part-bat-front-label', () => new THREE.PlaneGeometry(1.52, 1.05));
  const labelFront = new THREE.Mesh(frontLabelGeo, sideLabelMat);
  labelFront.position.set(0, 0.78, 1.25);
  const labelBack = new THREE.Mesh(frontLabelGeo, sideLabelMat);
  labelBack.rotation.y = Math.PI;
  labelBack.position.set(0, 0.78, -1.25);

  // Authentic snap terminals: hexagonal male (+) and flared socket (-)
  const metalMat = getTinnedLeadMat();
  const posStud = new THREE.Mesh(
    getSharedGeometry('part-bat-pos-stud', () => new THREE.CylinderGeometry(0.18, 0.21, 0.34, 6)),
    metalMat
  );
  posStud.position.set(0.32, 1.92, -0.58);
  posStud.castShadow = true;

  const negSocket = new THREE.Mesh(
    getSharedGeometry('part-bat-neg-sock', () => new THREE.CylinderGeometry(0.24, 0.2, 0.3, 18)),
    metalMat
  );
  negSocket.position.set(0.32, 1.9, 0.58);
  negSocket.castShadow = true;

  // Bent metal terminal tabs extending toward the board
  const tabPos = new THREE.Mesh(
    getBentLeadGeo('bat-tab-pos', [
      [0.32, 1.88, -0.58],
      [0.88, 1.88, -0.58],
      [1.04, 1.65, -0.58],
      [1.04, 0.16, -0.58]
    ], 0.055),
    metalMat
  );
  const tabNeg = new THREE.Mesh(
    getBentLeadGeo('bat-tab-neg', [
      [0.32, 1.88, 0.58],
      [0.88, 1.88, 0.58],
      [1.04, 1.65, 0.58],
      [1.04, 0.16, 0.58]
    ], 0.055),
    metalMat
  );

  // Embossed + and - polarity indicators (Rule 6: never rely on color alone)
  const redMat = getSharedMaterial('part-red-pbr', () =>
    new THREE.MeshStandardMaterial({ color: 0xe05a47, roughness: 0.32 })
  );
  const blueMat = getSharedMaterial('part-blue-pbr', () =>
    new THREE.MeshStandardMaterial({ color: 0x3d70b2, roughness: 0.32 })
  );
  const barH = getSharedGeometry('part-plus-h', () => new THREE.BoxGeometry(0.34, 0.05, 0.09));
  const barV = getSharedGeometry('part-plus-v', () => new THREE.BoxGeometry(0.09, 0.05, 0.34));
  const plusH = new THREE.Mesh(barH, redMat);
  plusH.position.set(-0.36, 1.8, -0.58);
  const plusV = new THREE.Mesh(barV, redMat);
  plusV.position.set(-0.36, 1.8, -0.58);
  const minusH = new THREE.Mesh(barH, blueMat);
  minusH.position.set(-0.36, 1.8, 0.58);

  g.add(body, cap, labelRight, labelLeft, labelFront, labelBack, posStud, negSocket, tabPos, tabNeg, plusH, plusV, minusH);
  return g;
}

// ---------------------------------------------------------------------------
// 2. SPST KNIFE SWITCH
// ---------------------------------------------------------------------------
export interface SwitchVisual {
  group: THREE.Group;
  setClosed: (closed: boolean) => void;
}

export function createSwitchMesh(): SwitchVisual {
  const g = new THREE.Group();
  g.userData.callout = { title: 'SPST Knife Switch', detail: 'Closed — conducting path' } as PartCalloutMeta;

  g.add(createContactShadow(1.3, 0.78));

  // Bevelled matte bakelite base
  const base = new THREE.Mesh(
    getSharedGeometry('part-sw-base-v2', () => createRoundedBoxGeometry(2.1, 0.32, 1.12, 0.07, 3)),
    getSharedMaterial('part-sw-base-mat-v2', () =>
      new THREE.MeshStandardMaterial({ color: 0x3d3630, roughness: 0.68, metalness: 0.05 })
    )
  );
  base.position.y = 0.18;
  base.castShadow = true;
  base.receiveShadow = true;

  // Printed base badge
  const swBadgeMat = getSharedMaterial('part-sw-label-mat', () => {
    const tex = getCanvasLabelTexture('sw-spst-badge', 256, 64, (ctx, w, h) => {
      ctx.fillStyle = '#2d2722';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#e4bd5b';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#fff5e4';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SPST  ON / OFF', w / 2, 42);
    });
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 });
  });
  const badge = new THREE.Mesh(
    getSharedGeometry('part-sw-badge', () => new THREE.PlaneGeometry(1.3, 0.3)),
    swBadgeMat
  );
  badge.rotation.x = -Math.PI / 2;
  badge.position.set(0, 0.345, 0.34);

  const brassMat = getBrassMat();
  const leadMat = getTinnedLeadMat();

  // Corner mounting screws
  const screwGeo = getSharedGeometry('part-sw-screw', () => new THREE.CylinderGeometry(0.07, 0.07, 0.05, 12));
  [
    [-0.86, 0.35, -0.38],
    [0.86, 0.35, -0.38],
    [-0.86, 0.35, 0.38],
    [0.86, 0.35, 0.38]
  ].forEach(([sx, sy, sz]) => {
    const sc = new THREE.Mesh(screwGeo, brassMat);
    sc.position.set(sx, sy, sz);
    g.add(sc);
  });

  // Brass saddle posts & knurled terminal nuts
  const postGeo = getSharedGeometry('part-sw-post-v2', () => createRoundedBoxGeometry(0.24, 0.54, 0.34, 0.04, 2));
  const pL = new THREE.Mesh(postGeo, brassMat);
  pL.position.set(-0.68, 0.54, 0);
  pL.castShadow = true;
  const pR = new THREE.Mesh(postGeo, brassMat);
  pR.position.set(0.68, 0.54, 0);
  pR.castShadow = true;

  // Bent metal terminal leads
  const leadL = new THREE.Mesh(
    getBentLeadGeo('sw-lead-l', [
      [-0.68, 0.44, 0],
      [-1.08, 0.44, 0],
      [-1.14, 0.08, 0]
    ], 0.05),
    leadMat
  );
  const leadR = new THREE.Mesh(
    getBentLeadGeo('sw-lead-r', [
      [0.68, 0.44, 0],
      [1.08, 0.44, 0],
      [1.14, 0.08, 0]
    ], 0.05),
    leadMat
  );

  // Pivoting brass blade + glossy red insulated handle
  const pivot = new THREE.Group();
  pivot.position.set(-0.68, 0.7, 0);
  const blade = new THREE.Mesh(
    getSharedGeometry('part-sw-blade-v2', () => createRoundedBoxGeometry(1.46, 0.11, 0.15, 0.025, 2)),
    brassMat
  );
  blade.position.x = 0.72;
  blade.castShadow = true;

  const handle = new THREE.Mesh(
    getSharedGeometry('part-sw-handle-v2', () => {
      const pts = [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(0.14, 0.04),
        new THREE.Vector2(0.19, 0.18),
        new THREE.Vector2(0.18, 0.46),
        new THREE.Vector2(0.13, 0.56),
        new THREE.Vector2(0.01, 0.58)
      ];
      const geo = new THREE.LatheGeometry(pts, 18);
      geo.rotateZ(-Math.PI / 2);
      return geo;
    }),
    getSharedMaterial('part-sw-red-v2', () =>
      new THREE.MeshStandardMaterial({ color: 0xd94e3b, roughness: 0.22, metalness: 0.06 })
    )
  );
  handle.position.set(1.36, 0.04, 0);
  handle.castShadow = true;
  pivot.add(blade, handle);

  g.add(base, badge, pL, pR, leadL, leadR, pivot);

  return {
    group: g,
    setClosed: (closed: boolean) => {
      pivot.rotation.z = closed ? 0 : 0.68;
      g.userData.callout = {
        title: 'SPST Knife Switch',
        detail: closed ? 'CLOSED — current can flow' : 'OPEN — circuit broken'
      } as PartCalloutMeta;
    }
  };
}

// ---------------------------------------------------------------------------
// 3. AXIAL CARBON FILM RESISTOR (with 4-band color code & dog-bone lathe body)
// ---------------------------------------------------------------------------
export interface ResistorVisual {
  group: THREE.Group;
  setOhms: (ohms: number) => void;
  setHot: (hot: boolean) => void;
  setHeatLevel: (level: number) => void;
  dispose: () => void;
}

export function createResistorMesh(initialOhms = 330): ResistorVisual {
  const g = new THREE.Group();
  g.userData.callout = {
    title: 'Carbon Film Resistor',
    detail: `${Math.round(initialOhms)} Ω (4-band color code)`
  } as PartCalloutMeta;

  g.add(createContactShadow(1.35, 0.52));

  const metalMat = getTinnedLeadMat();
  // Bent axial metal leads dipping cleanly into breadboard holes
  const leadL = new THREE.Mesh(
    getBentLeadGeo('res-lead-l', [
      [-0.78, 0.72, 0],
      [-1.32, 0.72, 0],
      [-1.4, 0.62, 0],
      [-1.4, 0.06, 0]
    ], 0.052),
    metalMat
  );
  const leadR = new THREE.Mesh(
    getBentLeadGeo('res-lead-r', [
      [0.78, 0.72, 0],
      [1.32, 0.72, 0],
      [1.4, 0.62, 0],
      [1.4, 0.06, 0]
    ], 0.052),
    metalMat
  );

  // Smooth bevelled dog-bone ceramic body via LatheGeometry
  const bodyGeo = getSharedGeometry('part-res-dogbone', () => {
    const pts = [
      new THREE.Vector2(0.06, -0.84),
      new THREE.Vector2(0.28, -0.82),
      new THREE.Vector2(0.4, -0.72),
      new THREE.Vector2(0.4, -0.54),
      new THREE.Vector2(0.34, -0.44),
      new THREE.Vector2(0.34, 0.44),
      new THREE.Vector2(0.4, 0.54),
      new THREE.Vector2(0.4, 0.72),
      new THREE.Vector2(0.28, 0.82),
      new THREE.Vector2(0.06, 0.84)
    ];
    const geo = new THREE.LatheGeometry(pts, 24);
    geo.rotateZ(Math.PI / 2);
    return geo;
  });

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xeed09d,
    emissive: 0x000000,
    emissiveIntensity: 0,
    roughness: 0.62,
    metalness: 0.03
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = 0.72;
  body.castShadow = true;
  body.receiveShadow = true;

  // Tinned metallic end-cap ferrules where the leads exit the ceramic body
  const capGeo = getSharedGeometry('part-res-ferrule', () => new THREE.CylinderGeometry(0.11, 0.14, 0.12, 14));
  const ferL = new THREE.Mesh(capGeo, metalMat);
  ferL.rotation.z = Math.PI / 2;
  ferL.position.set(-0.85, 0.72, 0);
  const ferR = new THREE.Mesh(capGeo, metalMat);
  ferR.rotation.z = -Math.PI / 2;
  ferR.position.set(0.85, 0.72, 0);

  // 4 glossy / metallic color-code bands
  const bandGeo = getSharedGeometry('part-res-band-v2', () => new THREE.CylinderGeometry(0.352, 0.352, 0.135, 22));
  const colors = getResistorBandHex(initialOhms);
  const positions = [-0.42, -0.15, 0.12, 0.44];
  const bandMats: THREE.MeshStandardMaterial[] = [];

  positions.forEach((x, idx) => {
    const m = new THREE.MeshStandardMaterial({
      color: colors[idx],
      roughness: idx === 3 ? 0.22 : 0.26,
      metalness: idx === 3 ? 0.78 : 0.08
    });
    bandMats.push(m);
    const band = new THREE.Mesh(bandGeo, m);
    band.rotation.z = Math.PI / 2;
    band.position.set(x, 0.72, 0);
    g.add(band);
  });

  g.add(leadL, leadR, body, ferL, ferR);

  const baseCeramicColor = new THREE.Color(0xeed09d);
  const hotCeramicColor = new THREE.Color(0xd94826);

  const applyHeat = (level: number) => {
    const t = Math.max(0, Math.min(1, level));
    bodyMat.color.copy(baseCeramicColor).lerp(hotCeramicColor, t * 0.72);
    bodyMat.emissive.setHex(t > 0.08 ? 0xff4500 : 0x000000);
    bodyMat.emissiveIntensity = t > 0.08 ? t * 1.15 : 0;
  };

  return {
    group: g,
    setOhms: (ohms: number) => {
      const nextCols = getResistorBandHex(ohms);
      bandMats.forEach((m, i) => m.color.setHex(nextCols[i]));
      const label = ohms >= 1000 ? `${(ohms / 1000).toFixed(1)} kΩ` : `${Math.round(ohms)} Ω`;
      g.userData.callout = {
        title: 'Carbon Film Resistor',
        detail: `${label} (4-band color code)`
      } as PartCalloutMeta;
    },
    setHot: (hot: boolean) => {
      applyHeat(hot ? 1 : 0);
    },
    setHeatLevel: applyHeat,
    dispose: () => {
      bodyMat.dispose();
      bandMats.forEach((m) => m.dispose());
    }
  };
}

// ---------------------------------------------------------------------------
// 4. 5mm LED (T-1 3/4 Epoxy Dome with internal metal anvil/post + unequal leads)
// ---------------------------------------------------------------------------
export interface LedVisual {
  group: THREE.Group;
  setState: (
    brightness: number,
    effect: 'none' | 'heat_glow' | 'smoke' | 'fuse_blow' | 'reverse_block',
    lowPower?: boolean
  ) => void;
  updateSmoke: (dt: number, reducedMotion?: boolean) => boolean;
  dispose: () => void;
}

export function createLedMesh(hexColor = 0xe05a47): LedVisual {
  const g = new THREE.Group();
  g.userData.callout = { title: '5mm LED', detail: 'Anode (+) long leg • Cathode (−) short leg' } as PartCalloutMeta;

  g.add(createContactShadow(0.76, 0.76));

  const metalMat = getTinnedLeadMat();
  // Unequal bent metal leads (longer anode on left, shorter cathode on right)
  const legA = new THREE.Mesh(
    getBentLeadGeo('led-leg-a', [
      [-0.22, 0.96, 0],
      [-0.22, 0.56, 0],
      [-0.3, 0.44, 0],
      [-0.3, 0.04, 0]
    ], 0.046),
    metalMat
  );
  const legC = new THREE.Mesh(
    getBentLeadGeo('led-leg-c', [
      [0.22, 0.96, 0],
      [0.22, 0.58, 0],
      [0.28, 0.46, 0],
      [0.28, 0.08, 0]
    ], 0.046),
    metalMat
  );

  // Visible internal cathode anvil & anode post inside the translucent epoxy dome
  const anvil = new THREE.Mesh(
    getSharedGeometry('part-led-anvil', () => new THREE.BoxGeometry(0.18, 0.44, 0.08)),
    metalMat
  );
  anvil.position.set(0.14, 1.24, 0);
  const post = new THREE.Mesh(
    getSharedGeometry('part-led-post', () => new THREE.BoxGeometry(0.1, 0.36, 0.08)),
    metalMat
  );
  post.position.set(-0.16, 1.2, 0);

  const dieMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const die = new THREE.Mesh(
    getSharedGeometry('part-led-die', () => new THREE.SphereGeometry(0.12, 12, 12)),
    dieMat
  );
  die.position.set(0.08, 1.44, 0);

  // Glossy translucent epoxy dome with bevelled flange
  const domeMat = new THREE.MeshStandardMaterial({
    color: hexColor,
    emissive: hexColor,
    emissiveIntensity: 0.12,
    roughness: 0.12,
    metalness: 0.06,
    transparent: true,
    opacity: 0.84
  });

  const domeGeo = getSharedGeometry('part-led-lathe-dome', () => {
    const pts: THREE.Vector2[] = [
      new THREE.Vector2(0.01, 0.86),
      new THREE.Vector2(0.62, 0.86),
      new THREE.Vector2(0.65, 0.92),
      new THREE.Vector2(0.65, 1.05),
      new THREE.Vector2(0.55, 1.09),
      new THREE.Vector2(0.55, 1.72)
    ];
    for (let i = 1; i <= 10; i++) {
      const a = (i / 10) * (Math.PI / 2);
      pts.push(new THREE.Vector2(Math.cos(a) * 0.55, 1.72 + Math.sin(a) * 0.55));
    }
    return new THREE.LatheGeometry(pts, 28);
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.castShadow = true;

  const haloMat = new THREE.MeshBasicMaterial({
    color: hexColor,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const halo = new THREE.Mesh(
    getSharedGeometry('part-led-halo', () => new THREE.SphereGeometry(1.05, 18, 18)),
    haloMat
  );
  halo.position.y = 1.62;

  // Soft radial bloom sprite for realistic optical LED glow (uses shared radial glow CanvasTexture)
  const bloomTex = getCanvasLabelTexture('led-bloom-radial', 128, 128, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.32, 'rgba(255,255,255,0.52)');
    grad.addColorStop(0.68, 'rgba(255,255,255,0.14)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
  const bloomMat = new THREE.SpriteMaterial({
    map: bloomTex,
    color: hexColor,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const bloomSprite = new THREE.Sprite(bloomMat);
  bloomSprite.position.y = 1.65;
  bloomSprite.scale.set(2.4, 2.4, 1);

  // Local LED PointLight casting colored glow onto the workbench (disabled automatically in low-power mode)
  const ledLight = new THREE.PointLight(hexColor, 0, 5.2, 1.8);
  ledLight.position.set(0, 1.75, 0);

  const smokeMat = new THREE.MeshBasicMaterial({ color: 0x495057, transparent: true, opacity: 0 });
  const smokeGeo = getSharedGeometry('part-smoke-puff', () => new THREE.SphereGeometry(0.28, 12, 12));
  const puffs = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(smokeGeo, smokeMat);
    m.visible = false;
    g.add(m);
    return m;
  });

  g.add(legA, legC, anvil, post, die, dome, halo, bloomSprite, ledLight);

  let smoking = false;
  let smokeClock = 0;

  return {
    group: g,
    setState: (brightness, effect, lowPower = false) => {
      smoking = effect === 'smoke';
      if (effect === 'smoke' || effect === 'heat_glow') {
        domeMat.color.setHex(0xff3300);
        domeMat.emissive.setHex(0xff5500);
        domeMat.emissiveIntensity = effect === 'smoke' ? 2.2 : 1.5;
        dieMat.color.setHex(0xfff3b0);
        haloMat.color.setHex(0xff4400);
        haloMat.opacity = 0.42;
        bloomMat.color.setHex(0xff5500);
        bloomMat.opacity = lowPower ? 0.3 : 0.78;
        bloomSprite.scale.set(2.9, 2.9, 1);
        ledLight.color.setHex(0xff4400);
        ledLight.intensity = lowPower ? 0 : 2.6;
      } else {
        const b = Math.max(0, Math.min(1.4, brightness));
        domeMat.color.setHex(hexColor);
        domeMat.emissive.setHex(hexColor);
        domeMat.emissiveIntensity = 0.08 + b * 1.65;
        dieMat.color.setHex(b > 0.1 ? 0xffffff : 0x888888);
        haloMat.color.setHex(hexColor);
        haloMat.opacity = b * 0.34;
        bloomMat.color.setHex(hexColor);
        bloomMat.opacity = lowPower ? Math.min(0.35, b * 0.28) : Math.min(0.88, b * 0.72);
        const bs = 1.6 + b * 1.45;
        bloomSprite.scale.set(bs, bs, 1);
        ledLight.color.setHex(hexColor);
        ledLight.intensity = lowPower ? 0 : b * 2.4;
      }
      puffs.forEach((p, idx) => {
        p.visible = smoking;
        if (smoking) {
          p.position.set(idx === 1 ? 0.14 : -0.1, 2.35 + idx * 0.55, 0);
          const s = 0.8 + idx * 0.35;
          p.scale.set(s, s, s);
        }
      });
      smokeMat.opacity = smoking ? 0.58 : 0;
    },
    updateSmoke: (dt, reducedMotion = false) => {
      if (!smoking) return false;
      smokeMat.opacity = 0.58;
      if (reducedMotion) return false; // Keep static smoke puffs visible without motion
      smokeClock += dt;
      puffs.forEach((p, idx) => {
        const phase = (smokeClock * 0.9 + idx * 0.33) % 1;
        p.position.set(Math.sin(phase * 5 + idx) * 0.22, 2.25 + phase * 1.9, Math.cos(phase * 4) * 0.14);
        const s = 0.65 + phase * 1.35;
        p.scale.set(s, s, s);
      });
      return true;
    },
    dispose: () => {
      domeMat.dispose();
      dieMat.dispose();
      haloMat.dispose();
      bloomMat.dispose();
      smokeMat.dispose();
    }
  };
}

// ---------------------------------------------------------------------------
// 5. ELECTROLYTIC CAPACITOR (Radial Aluminum Can + Canvas Label + Charge Bar)
// ---------------------------------------------------------------------------
export interface CapacitorVisual {
  group: THREE.Group;
  setChargeRatio: (ratio: number) => void;
  dispose: () => void;
}

export function createCapacitorMesh(showChargeMeter = false): CapacitorVisual {
  const g = new THREE.Group();
  g.userData.callout = { title: 'Electrolytic Capacitor', detail: '1000 µF 16V • Stores electric charge' } as PartCalloutMeta;

  g.add(createContactShadow(0.86, 0.86));

  const metalMat = getTinnedLeadMat();
  const legPos = new THREE.Mesh(
    getBentLeadGeo('cap-leg-pos', [
      [-0.24, 0.56, 0],
      [-0.24, 0.04, 0]
    ], 0.048),
    metalMat
  );
  const legNeg = new THREE.Mesh(
    getBentLeadGeo('cap-leg-neg', [
      [0.24, 0.56, 0],
      [0.24, 0.08, 0]
    ], 0.048),
    metalMat
  );

  // Canvas-texture wrapped sleeve with white negative stripe & printed 1000µF 16V spec
  const sleeveMat = getSharedMaterial('part-cap-sleeve-mat', () => {
    const tex = getCanvasLabelTexture('cap-1000uf-sleeve', 512, 256, (ctx, w, h) => {
      ctx.fillStyle = '#1d3557';
      ctx.fillRect(0, 0, w, h);
      // Polarity negative white stripe
      ctx.fillStyle = '#eef4f8';
      ctx.fillRect(w * 0.72, 0, w * 0.14, h);
      ctx.fillStyle = '#1d3557';
      ctx.font = 'bold 46px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('−', w * 0.79, 76);
      ctx.fillText('−', w * 0.79, 152);
      ctx.fillText('−', w * 0.79, 224);
      // Main printed rating
      ctx.fillStyle = '#f8f9fa';
      ctx.font = 'bold 42px system-ui, sans-serif';
      ctx.fillText('1000 µF', w * 0.36, 110);
      ctx.fillStyle = '#a8dadc';
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillText('16V • 105°C', w * 0.36, 165);
    });
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.46, metalness: 0.12 });
  });

  const can = new THREE.Mesh(
    getSharedGeometry('part-cap-can-v2', () => new THREE.CylinderGeometry(0.7, 0.7, 1.72, 28, 1, true)),
    sleeveMat
  );
  can.position.y = 1.38;
  can.rotation.y = 0.55; // Orient "1000 µF 16V" label & negative stripe toward front camera
  can.castShadow = true;

  // Bevelled crimped top rim + scored aluminum vent cap
  const rim = new THREE.Mesh(
    getSharedGeometry('part-cap-rim', () => new THREE.TorusGeometry(0.65, 0.075, 10, 28)),
    getSharedMaterial('part-cap-navy-rim', () =>
      new THREE.MeshStandardMaterial({ color: 0x162944, roughness: 0.38, metalness: 0.15 })
    )
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 2.24;

  const ventMat = getSharedMaterial('part-cap-vent-mat', () => {
    const tex = getCanvasLabelTexture('cap-k-vent', 128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#ced4da';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#6c757d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(w * 0.25, h * 0.25);
      ctx.lineTo(w * 0.75, h * 0.75);
      ctx.moveTo(w * 0.75, h * 0.25);
      ctx.lineTo(w * 0.25, h * 0.75);
      ctx.stroke();
    });
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.22, metalness: 0.86 });
  });
  const topDisc = new THREE.Mesh(
    getSharedGeometry('part-cap-top-disc', () => new THREE.CylinderGeometry(0.63, 0.63, 0.06, 24)),
    ventMat
  );
  topDisc.position.y = 2.24;

  const bottomPlug = new THREE.Mesh(
    getSharedGeometry('part-cap-bottom', () => new THREE.CylinderGeometry(0.68, 0.65, 0.12, 24)),
    getSharedMaterial('part-cap-rubber', () => new THREE.MeshStandardMaterial({ color: 0x26282b, roughness: 0.75 }))
  );
  bottomPlug.position.y = 0.52;

  g.add(legPos, legNeg, can, rim, topDisc, bottomPlug);

  let meterMat: THREE.MeshStandardMaterial | null = null;
  let meterMesh: THREE.Mesh | null = null;
  if (showChargeMeter) {
    const track = new THREE.Mesh(
      getSharedGeometry('part-cap-track', () => createRoundedBoxGeometry(0.32, 1.4, 0.08, 0.025, 2)),
      getSharedMaterial('part-cap-track-mat', () =>
        new THREE.MeshStandardMaterial({ color: 0x0f1c2e, roughness: 0.65 })
      )
    );
    track.position.set(0, 1.38, 0.68);
    g.add(track);

    meterMat = new THREE.MeshStandardMaterial({
      color: 0x2ec4b6,
      emissive: 0x2a9d8f,
      emissiveIntensity: 0.95,
      roughness: 0.22
    });
    meterMesh = new THREE.Mesh(
      getSharedGeometry('part-cap-meter-v2', () => createRoundedBoxGeometry(0.22, 1.3, 0.1, 0.03, 2)),
      meterMat
    );
    meterMesh.position.set(0, 1.38, 0.71);
    g.add(meterMesh);
  }

  return {
    group: g,
    setChargeRatio: (ratio: number) => {
      if (!meterMesh || !meterMat) return;
      const r = Math.max(0.06, Math.min(1, ratio));
      meterMesh.scale.y = r;
      meterMesh.position.y = 0.73 + (1.3 * r) / 2;
      meterMat.emissiveIntensity = 0.35 + r * 0.95;
      g.userData.callout = {
        title: 'Electrolytic Capacitor',
        detail: `Charge: ${Math.round(ratio * 100)}% (1000 µF 16V)`
      } as PartCalloutMeta;
    },
    dispose: () => {
      meterMat?.dispose();
    }
  };
}

// ---------------------------------------------------------------------------
// 6. ROTARY POTENTIOMETER (10kΩ Variable Resistor with Dial Scale & Fluted Knob)
// ---------------------------------------------------------------------------
export interface PotentiometerVisual {
  group: THREE.Group;
  setWiperPct: (pct: number) => void;
}

export function createPotentiometerMesh(): PotentiometerVisual {
  const g = new THREE.Group();
  g.userData.callout = { title: '10 kΩ Potentiometer', detail: 'Wiper at 50% — adjustable voltage divider' } as PartCalloutMeta;

  g.add(createContactShadow(1.08, 1.08));

  const metalMat = getTinnedLeadMat();
  const brassMat = getBrassMat();

  // 3 bent solder-lug leads (CCW, Wiper, CW)
  [-0.45, 0, 0.45].forEach((lx, i) => {
    const lug = new THREE.Mesh(
      getBentLeadGeo(`pot-lug-${i}`, [
        [lx, 0.45, 0.7],
        [lx, 0.45, 0.98],
        [lx, 0.06, 0.98]
      ], 0.045),
      metalMat
    );
    g.add(lug);
  });

  // Bevelled blue/steel housing
  const body = new THREE.Mesh(
    getSharedGeometry('part-pot-body-v2', () => new THREE.CylinderGeometry(0.92, 0.96, 0.62, 28)),
    getSharedMaterial('part-pot-blue-v2', () =>
      new THREE.MeshStandardMaterial({ color: 0x355f99, roughness: 0.46, metalness: 0.18 })
    )
  );
  body.position.y = 0.46;
  body.castShadow = true;

  // Printed dial plate on top of housing
  const dialMat = getSharedMaterial('part-pot-dial-mat', () => {
    const tex = getCanvasLabelTexture('pot-10k-dial', 256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#f8f1e6';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#355f99';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w * 0.42, Math.PI * 0.75, Math.PI * 2.25);
      ctx.stroke();
      ctx.fillStyle = '#241e18';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('10kΩ', w / 2, h * 0.88);
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText('0', w * 0.2, h * 0.78);
      ctx.fillText('100', w * 0.8, h * 0.78);
    });
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 });
  });
  const dial = new THREE.Mesh(
    getSharedGeometry('part-pot-dial', () => new THREE.CylinderGeometry(0.88, 0.88, 0.04, 28)),
    dialMat
  );
  dial.position.y = 0.78;

  // Brass hex mounting nut
  const hexNut = new THREE.Mesh(
    getSharedGeometry('part-pot-hex', () => new THREE.CylinderGeometry(0.46, 0.46, 0.16, 6)),
    brassMat
  );
  hexNut.position.y = 0.86;

  // Rotary bevelled amber knob with crisp white pointer bar
  const knobGroup = new THREE.Group();
  knobGroup.position.y = 1.24;

  const knob = new THREE.Mesh(
    getSharedGeometry('part-pot-knob-v2', () => {
      const pts = [
        new THREE.Vector2(0.01, -0.34),
        new THREE.Vector2(0.68, -0.34),
        new THREE.Vector2(0.7, -0.26),
        new THREE.Vector2(0.62, 0.28),
        new THREE.Vector2(0.54, 0.36),
        new THREE.Vector2(0.01, 0.36)
      ];
      return new THREE.LatheGeometry(pts, 20);
    }),
    getSharedMaterial('part-pot-amber-v2', () =>
      new THREE.MeshStandardMaterial({ color: 0xd98a2b, roughness: 0.28, metalness: 0.08 })
    )
  );
  knob.castShadow = true;

  const ptr = new THREE.Mesh(
    getSharedGeometry('part-pot-ptr-v2', () => createRoundedBoxGeometry(0.13, 0.08, 0.48, 0.02, 2)),
    getSharedMaterial('part-white-gloss', () =>
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 })
    )
  );
  ptr.position.set(0, 0.36, 0.18);
  knobGroup.add(knob, ptr);

  g.add(body, dial, hexNut, knobGroup);

  return {
    group: g,
    setWiperPct: (pct: number) => {
      knobGroup.rotation.y = (0.5 - pct / 100) * Math.PI * 1.5;
      g.userData.callout = {
        title: '10 kΩ Potentiometer',
        detail: `Wiper at ${Math.round(pct)}%`
      } as PartCalloutMeta;
    }
  };
}

// ---------------------------------------------------------------------------
// 7. NPN TRANSISTOR (Authentic TO-92 D-shaped package + printed 2N2222 face)
// ---------------------------------------------------------------------------
export interface TransistorVisual {
  group: THREE.Group;
  setActive: (active: boolean) => void;
  dispose: () => void;
}

export function createTransistorMesh(showRing = false): TransistorVisual {
  const g = new THREE.Group();
  g.userData.callout = { title: 'NPN Transistor (2N2222)', detail: 'TO-92 • E / B / C electronic switch' } as PartCalloutMeta;

  g.add(createContactShadow(0.78, 0.65));

  const metalMat = getTinnedLeadMat();
  // 3 splayed tinned metal leads (Emitter, Base, Collector)
  const leadE = new THREE.Mesh(
    getBentLeadGeo('bjt-lead-e', [
      [-0.24, 0.85, 0],
      [-0.36, 0.52, 0],
      [-0.4, 0.04, 0]
    ], 0.044),
    metalMat
  );
  const leadB = new THREE.Mesh(
    getBentLeadGeo('bjt-lead-b', [
      [0, 0.85, 0],
      [0, 0.04, 0]
    ], 0.044),
    metalMat
  );
  const leadC = new THREE.Mesh(
    getBentLeadGeo('bjt-lead-c', [
      [0.24, 0.85, 0],
      [0.36, 0.52, 0],
      [0.4, 0.04, 0]
    ], 0.044),
    metalMat
  );

  // Authentic bevelled TO-92 D-profile housing
  const to92Geo = getSharedGeometry('part-to92-body', () => {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, 0.56, 0, Math.PI, false);
    shape.lineTo(-0.56, -0.26);
    shape.lineTo(0.56, -0.26);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.05,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 3
    });
    geo.rotateX(-Math.PI / 2);
    geo.center();
    return geo;
  });

  const epoxyMat = getSharedMaterial('part-to92-epoxy', () =>
    new THREE.MeshStandardMaterial({ color: 0x252834, roughness: 0.58, metalness: 0.06 })
  );
  const body = new THREE.Mesh(to92Geo, epoxyMat);
  body.position.y = 1.42;
  body.castShadow = true;

  // Printed laser-etched markings on the flat front face
  const faceMat = getSharedMaterial('part-to92-face-mat', () => {
    const tex = getCanvasLabelTexture('to92-2n2222-face', 256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#252834';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#dde4ee';
      ctx.font = 'bold 42px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('2N2222', w / 2, 86);
      ctx.fillStyle = '#a8dadc';
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.fillText('NPN', w / 2, 144);
      ctx.fillStyle = '#f4a261';
      ctx.font = 'bold 30px monospace';
      ctx.fillText('E   B   C', w / 2, 214);
    });
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.52, metalness: 0.04 });
  });
  const face = new THREE.Mesh(
    getSharedGeometry('part-to92-face', () => new THREE.PlaneGeometry(0.96, 0.94)),
    faceMat
  );
  face.position.set(0, 1.42, 0.34);

  g.add(leadE, leadB, leadC, body, face);

  let ringMat: THREE.MeshStandardMaterial | null = null;
  if (showRing) {
    ringMat = new THREE.MeshStandardMaterial({
      color: 0x2a9d8f,
      emissive: 0x2a9d8f,
      emissiveIntensity: 0.25,
      roughness: 0.3
    });
    const ring = new THREE.Mesh(
      getSharedGeometry('part-to92-ring', () => new THREE.TorusGeometry(0.68, 0.065, 12, 28)),
      ringMat
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.82;
    g.add(ring);
  }

  return {
    group: g,
    setActive: (active: boolean) => {
      if (ringMat) {
        ringMat.emissiveIntensity = active ? 1.45 : 0.15;
      }
      g.userData.callout = {
        title: 'NPN Transistor (2N2222)',
        detail: active ? 'SATURATED — Collector→Emitter ON' : 'CUTOFF — waiting for base current'
      } as PartCalloutMeta;
    },
    dispose: () => {
      ringMat?.dispose();
    }
  };
}

// ---------------------------------------------------------------------------
// 8. BRUSHED DC HOBBY MOTOR (130 Steel Can + Nylon End-Bell + Fan Rotor)
// ---------------------------------------------------------------------------
export interface DcMotorVisual {
  group: THREE.Group;
  rotor: THREE.Group;
}

export function createDcMotorMesh(): DcMotorVisual {
  const g = new THREE.Group();
  g.userData.callout = { title: 'Brushed DC Motor', detail: '3–9V • Converts current into rotation' } as PartCalloutMeta;

  g.add(createContactShadow(1.05, 1.05));

  const steelMat = getBrushedSteelMat();
  const brassMat = getBrassMat();
  const copperMat = getCopperMat();

  // Nylon rear end-bell (bottom)
  const endBell = new THREE.Mesh(
    getSharedGeometry('part-mot-bell', () => new THREE.CylinderGeometry(0.84, 0.8, 0.36, 26)),
    getSharedMaterial('part-mot-nylon', () =>
      new THREE.MeshStandardMaterial({ color: 0x2c3038, roughness: 0.66, metalness: 0.04 })
    )
  );
  endBell.position.y = 0.24;
  endBell.castShadow = true;

  // Twin copper solder tabs + metal leads
  const tabL = new THREE.Mesh(
    getBentLeadGeo('mot-tab-l', [
      [-0.78, 0.28, 0],
      [-1.08, 0.28, 0],
      [-1.12, 0.06, 0]
    ], 0.048),
    copperMat
  );
  const tabR = new THREE.Mesh(
    getBentLeadGeo('mot-tab-r', [
      [0.78, 0.28, 0],
      [1.08, 0.28, 0],
      [1.12, 0.06, 0]
    ], 0.048),
    copperMat
  );

  // Brushed steel motor can with canvas printed spec wrap
  const canMat = getSharedMaterial('part-mot-can-mat', () => {
    const tex = getCanvasLabelTexture('motor-130-wrap', 512, 256, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, '#9fa8b4');
      grad.addColorStop(0.5, '#d3dae3');
      grad.addColorStop(1, '#9fa8b4');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#2b303a';
      ctx.font = 'bold 42px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DC 3–9V', w / 2, 118);
      ctx.font = 'bold 26px monospace';
      ctx.fillText('TYPE 130 MOTOR', w / 2, 168);
    });
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.28, metalness: 0.78 });
  });
  const body = new THREE.Mesh(
    getSharedGeometry('part-mot-can-v2', () => new THREE.CylinderGeometry(0.86, 0.86, 1.48, 28)),
    canMat
  );
  body.position.y = 1.12;
  body.rotation.y = -Math.PI / 2; // Orient "DC 3-9V • TYPE 130 MOTOR" label toward front camera
  body.castShadow = true;

  // Stepped brass bearing boss & steel shaft
  const boss = new THREE.Mesh(
    getSharedGeometry('part-mot-boss', () => new THREE.CylinderGeometry(0.32, 0.38, 0.18, 20)),
    brassMat
  );
  boss.position.y = 1.94;
  const shaft = new THREE.Mesh(
    getSharedGeometry('part-mot-shaft', () => new THREE.CylinderGeometry(0.11, 0.11, 0.42, 16)),
    steelMat
  );
  shaft.position.y = 2.16;

  // Bevelled 3-blade propeller rotor
  const rotor = new THREE.Group();
  rotor.position.y = 2.24;
  const hub = new THREE.Mesh(
    getSharedGeometry('part-mot-hub', () => new THREE.CylinderGeometry(0.24, 0.28, 0.24, 18)),
    getSharedMaterial('part-mot-blade-mat-v2', () =>
      new THREE.MeshStandardMaterial({ color: 0x3568a8, roughness: 0.26, metalness: 0.08 })
    )
  );
  rotor.add(hub);

  const bladeGeo = getSharedGeometry('part-mot-blade-v2', () => createRoundedBoxGeometry(1.25, 0.07, 0.34, 0.03, 2));
  const bladeMat = getSharedMaterial('part-mot-blade-mat-v2', () =>
    new THREE.MeshStandardMaterial({ color: 0x3568a8, roughness: 0.26, metalness: 0.08 })
  );
  for (let i = 0; i < 3; i++) {
    const piv = new THREE.Group();
    piv.rotation.y = (i * Math.PI * 2) / 3;
    const b = new THREE.Mesh(bladeGeo, bladeMat);
    b.position.x = 0.68;
    b.rotation.x = 0.24; // aerodynamic pitch
    b.castShadow = true;
    piv.add(b);
    rotor.add(piv);
  }

  g.add(endBell, tabL, tabR, body, boss, shaft, rotor);
  return { group: g, rotor };
}

// ---------------------------------------------------------------------------
// 9. PIEZO ACOUSTIC BUZZER (Bevelled Matte Drum + Sound Port + Brass Piezo Disc)
// ---------------------------------------------------------------------------
export function createBuzzerMesh(): THREE.Group {
  const g = new THREE.Group();
  g.userData.callout = { title: 'Piezo Acoustic Buzzer', detail: '3–12V • Vibrating piezo sounder' } as PartCalloutMeta;

  g.add(createContactShadow(0.95, 0.95));

  const metalMat = getTinnedLeadMat();
  const legPos = new THREE.Mesh(
    getBentLeadGeo('buz-leg-p', [
      [-0.36, 0.36, 0],
      [-0.36, 0.04, 0]
    ], 0.045),
    metalMat
  );
  const legNeg = new THREE.Mesh(
    getBentLeadGeo('buz-leg-n', [
      [0.36, 0.36, 0],
      [0.36, 0.06, 0]
    ], 0.045),
    metalMat
  );

  // Bevelled matte-black ABS drum via LatheGeometry
  const drumGeo = getSharedGeometry('part-buz-drum', () => {
    const pts = [
      new THREE.Vector2(0.01, 0.3),
      new THREE.Vector2(0.84, 0.3),
      new THREE.Vector2(0.88, 0.36),
      new THREE.Vector2(0.88, 1.18),
      new THREE.Vector2(0.82, 1.24),
      new THREE.Vector2(0.28, 1.24),
      new THREE.Vector2(0.24, 1.12),
      new THREE.Vector2(0.01, 1.12)
    ];
    return new THREE.LatheGeometry(pts, 28);
  });
  const drum = new THREE.Mesh(
    drumGeo,
    getSharedMaterial('part-buz-abs', () =>
      new THREE.MeshStandardMaterial({ color: 0x20232a, roughness: 0.56, metalness: 0.08 })
    )
  );
  drum.castShadow = true;

  // Exposed brass piezo diaphragm inside the recessed sound hole
  const piezoDisc = new THREE.Mesh(
    getSharedGeometry('part-buz-disc', () => new THREE.CylinderGeometry(0.22, 0.22, 0.04, 18)),
    getBrassMat()
  );
  piezoDisc.position.y = 1.13;

  // Printed top ring label (+ PIEZO 5V)
  const topLabelMat = getSharedMaterial('part-buz-top-mat', () => {
    const tex = getCanvasLabelTexture('buz-top-label', 256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#20232a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#d98a2b';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w * 0.43, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#f8f9fa';
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('+  PIEZO', w / 2, 62);
      ctx.font = 'bold 26px monospace';
      ctx.fillStyle = '#adb5bd';
      ctx.fillText('5V BUZZER', w / 2, 214);
      // Center hole cutout visual
      ctx.fillStyle = '#111317';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w * 0.14, 0, Math.PI * 2);
      ctx.fill();
    });
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.44 });
  });
  const topRing = new THREE.Mesh(
    getSharedGeometry('part-buz-top-ring', () => new THREE.RingGeometry(0.26, 0.8, 28)),
    topLabelMat
  );
  topRing.rotation.x = -Math.PI / 2;
  topRing.position.y = 1.248;

  g.add(legPos, legNeg, drum, piezoDisc, topRing);
  return g;
}

// ---------------------------------------------------------------------------
// 10. PHOTORESISTOR / LDR (Ceramic Disc + Serpentine CdS Track + Clear Lens)
// ---------------------------------------------------------------------------
export function createLdrMesh(): THREE.Group {
  const g = new THREE.Group();
  g.userData.callout = { title: 'Photoresistor (LDR)', detail: 'Resistance drops as light increases' } as PartCalloutMeta;

  g.add(createContactShadow(0.75, 0.6));

  const metalMat = getTinnedLeadMat();
  const legL = new THREE.Mesh(
    getBentLeadGeo('ldr-leg-l', [
      [-0.24, 0.92, 0],
      [-0.24, 0.04, 0]
    ], 0.045),
    metalMat
  );
  const legR = new THREE.Mesh(
    getBentLeadGeo('ldr-leg-r', [
      [0.24, 0.92, 0],
      [0.24, 0.04, 0]
    ], 0.045),
    metalMat
  );

  // Bevelled ceramic wafer disc
  const wafer = new THREE.Mesh(
    getSharedGeometry('part-ldr-wafer', () => new THREE.CylinderGeometry(0.72, 0.74, 0.24, 28)),
    getSharedMaterial('part-ldr-ceramic', () =>
      new THREE.MeshStandardMaterial({ color: 0xf2e5d5, roughness: 0.62, metalness: 0.02 })
    )
  );
  wafer.position.y = 1.04;
  wafer.castShadow = true;

  // Canvas-texture serpentine CdS photosensitive wave track
  const faceMat = getSharedMaterial('part-ldr-face-mat', () => {
    const tex = getCanvasLabelTexture('ldr-cds-track', 256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#e7c8a0';
      ctx.fillRect(0, 0, w, h);
      // Metallic silver electrodes on top and bottom arcs
      ctx.fillStyle = '#c8d0d8';
      ctx.fillRect(0, 0, w, 46);
      ctx.fillRect(0, h - 46, w, 46);
      // Crisp terracotta serpentine CdS zig-zag path
      ctx.strokeStyle = '#c84b31';
      ctx.lineWidth = 16;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      const rows = 5;
      for (let i = 0; i < rows; i++) {
        const y = 62 + i * 33;
        if (i % 2 === 0) {
          ctx.moveTo(36, y);
          ctx.lineTo(w - 36, y);
        } else {
          ctx.moveTo(w - 36, y);
          ctx.lineTo(36, y);
        }
      }
      ctx.stroke();
    });
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.34, metalness: 0.14 });
  });
  const face = new THREE.Mesh(
    getSharedGeometry('part-ldr-face', () => new THREE.CylinderGeometry(0.66, 0.66, 0.03, 28)),
    faceMat
  );
  face.position.y = 1.17;

  // Glossy protective epoxy lens cap
  const lens = new THREE.Mesh(
    getSharedGeometry('part-ldr-lens', () => new THREE.SphereGeometry(0.68, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.32)),
    getSharedMaterial('part-ldr-epoxy', () =>
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.1,
        metalness: 0.05,
        transparent: true,
        opacity: 0.34
      })
    )
  );
  lens.position.y = 0.84;

  g.add(legL, legR, wafer, face, lens);
  return g;
}

// ---------------------------------------------------------------------------
// BONUS: GLASS CARTRIDGE FUSE & 555 TIMER IC (for complete workbench polish)
// ---------------------------------------------------------------------------
export interface FuseVisual {
  group: THREE.Group;
  setBlown: (blown: boolean) => void;
  updateBlowSmoke: (dt: number, reducedMotion?: boolean) => boolean;
  dispose: () => void;
}

export function createFuseMesh(): FuseVisual {
  const g = new THREE.Group();
  g.userData.callout = { title: 'Glass Safety Fuse', detail: 'Intact — melts open on over-current' } as PartCalloutMeta;
  g.add(createContactShadow(1.25, 0.46));

  const metalMat = getTinnedLeadMat();
  const capGeo = getSharedGeometry('part-fuse-cap', () => new THREE.CylinderGeometry(0.32, 0.32, 0.42, 20));
  const capL = new THREE.Mesh(capGeo, getBrushedSteelMat());
  capL.rotation.z = Math.PI / 2;
  capL.position.set(-0.78, 0.68, 0);
  capL.castShadow = true;
  const capR = new THREE.Mesh(capGeo, getBrushedSteelMat());
  capR.rotation.z = Math.PI / 2;
  capR.position.set(0.78, 0.68, 0);
  capR.castShadow = true;

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8fb,
    roughness: 0.1,
    metalness: 0.05,
    transparent: true,
    opacity: 0.45
  });
  const glass = new THREE.Mesh(
    getSharedGeometry('part-fuse-glass-v2', () => new THREE.CylinderGeometry(0.29, 0.29, 1.24, 22)),
    glassMat
  );
  glass.rotation.z = Math.PI / 2;
  glass.position.y = 0.68;

  const filament = new THREE.Mesh(
    getSharedGeometry('part-fuse-fil', () => new THREE.CylinderGeometry(0.024, 0.024, 1.35, 8)),
    getCopperMat()
  );
  filament.rotation.z = Math.PI / 2;
  filament.position.y = 0.68;

  // Snapped stubs & charred glass smoke puffs (visible only when blown)
  const stubGeo = getSharedGeometry('part-fuse-stub', () => new THREE.CylinderGeometry(0.024, 0.024, 0.36, 8));
  const stubL = new THREE.Mesh(stubGeo, getCopperMat());
  stubL.rotation.z = Math.PI / 2 + 0.25;
  stubL.position.set(-0.42, 0.72, 0);
  stubL.visible = false;
  const stubR = new THREE.Mesh(stubGeo, getCopperMat());
  stubR.rotation.z = Math.PI / 2 - 0.28;
  stubR.position.set(0.42, 0.64, 0);
  stubR.visible = false;

  const smokeMat = new THREE.MeshBasicMaterial({ color: 0x3b3f46, transparent: true, opacity: 0 });
  const smokeGeo = getSharedGeometry('part-smoke-puff', () => new THREE.SphereGeometry(0.28, 12, 12));
  const puffs = [0, 1].map(() => {
    const m = new THREE.Mesh(smokeGeo, smokeMat);
    m.visible = false;
    g.add(m);
    return m;
  });

  const leadL = new THREE.Mesh(
    getBentLeadGeo('fuse-lead-l', [
      [-0.95, 0.68, 0],
      [-1.22, 0.68, 0],
      [-1.26, 0.06, 0]
    ], 0.045),
    metalMat
  );
  const leadR = new THREE.Mesh(
    getBentLeadGeo('fuse-lead-r', [
      [0.95, 0.68, 0],
      [1.22, 0.68, 0],
      [1.26, 0.06, 0]
    ], 0.045),
    metalMat
  );

  g.add(capL, capR, glass, filament, stubL, stubR, leadL, leadR);

  let blown = false;
  let clock = 0;

  return {
    group: g,
    setBlown: (isBlown: boolean) => {
      blown = isBlown;
      filament.visible = !isBlown;
      stubL.visible = isBlown;
      stubR.visible = isBlown;
      glassMat.color.setHex(isBlown ? 0x3a3a3c : 0xf4f8fb);
      glassMat.opacity = isBlown ? 0.72 : 0.45;
      puffs.forEach((p, idx) => {
        p.visible = isBlown;
        if (isBlown) {
          p.position.set(idx === 0 ? -0.1 : 0.12, 1.25 + idx * 0.45, 0);
          p.scale.setScalar(0.75 + idx * 0.25);
        }
      });
      smokeMat.opacity = isBlown ? 0.5 : 0;
      g.userData.callout = {
        title: 'Glass Safety Fuse',
        detail: isBlown ? 'BLOWN — filament melted open!' : 'Intact — melts open on over-current'
      } as PartCalloutMeta;
    },
    updateBlowSmoke: (dt: number, reducedMotion = false) => {
      if (!blown || reducedMotion) return false;
      clock += dt;
      puffs.forEach((p, idx) => {
        const phase = (clock * 0.8 + idx * 0.5) % 1;
        p.position.set(Math.sin(phase * 4 + idx) * 0.16, 1.15 + phase * 1.4, 0);
        const s = 0.55 + phase * 1.1;
        p.scale.setScalar(s);
      });
      return true;
    },
    dispose: () => {
      glassMat.dispose();
      smokeMat.dispose();
    }
  };
}

export function createTimerIcMesh(): THREE.Group {
  const g = new THREE.Group();
  g.userData.callout = { title: 'NE555 Timer IC', detail: '8-pin DIP • Generates PWM pulses' } as PartCalloutMeta;
  g.add(createContactShadow(1.3, 0.9));

  const body = new THREE.Mesh(
    getSharedGeometry('part-ic-body-v2', () => createRoundedBoxGeometry(2.1, 0.54, 1.32, 0.06, 2)),
    getSharedMaterial('part-to92-epoxy', () =>
      new THREE.MeshStandardMaterial({ color: 0x252834, roughness: 0.58, metalness: 0.06 })
    )
  );
  body.position.y = 0.58;
  body.castShadow = true;

  const topMat = getSharedMaterial('part-ic-top-mat', () => {
    const tex = getCanvasLabelTexture('ic-ne555-top', 256, 160, (ctx, w, h) => {
      ctx.fillStyle = '#252834';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#15171e';
      ctx.beginPath();
      ctx.arc(0, h / 2, 22, -Math.PI / 2, Math.PI / 2);
      ctx.fill();
      ctx.fillStyle = '#dfe6ef';
      ctx.font = 'bold 42px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('NE555P', w / 2 + 8, 76);
      ctx.fillStyle = '#9aa6b8';
      ctx.font = 'bold 22px monospace';
      ctx.fillText('PWM TIMER', w / 2 + 8, 118);
    });
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 });
  });
  const topLabel = new THREE.Mesh(
    getSharedGeometry('part-ic-top-plane', () => new THREE.PlaneGeometry(1.9, 1.1)),
    topMat
  );
  topLabel.rotation.x = -Math.PI / 2;
  topLabel.position.y = 0.855;

  const leadMat = getTinnedLeadMat();
  const legGeo = getSharedGeometry('part-ic-leg', () => new THREE.BoxGeometry(0.11, 0.44, 0.08));
  for (let i = 0; i < 4; i++) {
    const x = -0.72 + i * 0.48;
    const legF = new THREE.Mesh(legGeo, leadMat);
    legF.position.set(x, 0.24, 0.68);
    const legB = new THREE.Mesh(legGeo, leadMat);
    legB.position.set(x, 0.24, -0.68);
    g.add(legF, legB);
  }

  g.add(body, topLabel);
  return g;
}

// ---------------------------------------------------------------------------
// CURVED INSULATED JUMPER WIRE
// ---------------------------------------------------------------------------
export interface WireVisual {
  mesh: THREE.Mesh;
  curve: THREE.QuadraticBezierCurve3;
  dispose: () => void;
}

export function createCurveWire(start: THREE.Vector3, end: THREE.Vector3, hexColor: number): WireVisual {
  const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  mid.y += 0.95;
  const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
  const geo = new THREE.TubeGeometry(curve, 22, 0.085, 10, false);
  const mat = new THREE.MeshStandardMaterial({ color: hexColor, roughness: 0.36, metalness: 0.04 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return {
    mesh,
    curve,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    }
  };
}
