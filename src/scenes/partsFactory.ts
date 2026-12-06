// Procedural 3D Electronic Component Builders (pure Three.js, zero DOM access)
// Uses shared geometry/material pools for 60fps on mid-range phones.

import * as THREE from 'three';
import { getSharedGeometry, getSharedMaterial } from './sharedAssets.ts';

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

export function createBatteryMesh(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    getSharedGeometry('part-bat-body', () => new THREE.BoxGeometry(1.8, 1.5, 2.4)),
    getSharedMaterial('part-bat-teal', () => new THREE.MeshStandardMaterial({ color: 0x2a9d8f, roughness: 0.44 }))
  );
  body.position.y = 0.78;
  body.castShadow = true;
  body.receiveShadow = true;

  const cap = new THREE.Mesh(
    getSharedGeometry('part-bat-cap', () => new THREE.BoxGeometry(1.84, 0.42, 2.44)),
    getSharedMaterial('part-bat-amber', () => new THREE.MeshStandardMaterial({ color: 0xd98a2b, roughness: 0.38 }))
  );
  cap.position.y = 1.52;
  cap.castShadow = true;

  const metalMat = getSharedMaterial('part-metal', () =>
    new THREE.MeshStandardMaterial({ color: 0xd8dee9, roughness: 0.25, metalness: 0.8 })
  );
  const termGeo = getSharedGeometry('part-bat-term', () => new THREE.CylinderGeometry(0.2, 0.24, 0.32, 16));
  const tPos = new THREE.Mesh(termGeo, metalMat);
  tPos.position.set(0.35, 1.86, -0.6);
  const tNeg = new THREE.Mesh(termGeo, metalMat);
  tNeg.position.set(0.35, 1.86, 0.6);

  // Embossed + and - polarity indicators (Rule 6: never rely on color alone)
  const redMat = getSharedMaterial('part-red', () => new THREE.MeshBasicMaterial({ color: 0xe05a47 }));
  const blueMat = getSharedMaterial('part-blue', () => new THREE.MeshBasicMaterial({ color: 0x3d70b2 }));
  const barH = getSharedGeometry('part-plus-h', () => new THREE.BoxGeometry(0.32, 0.04, 0.08));
  const barV = getSharedGeometry('part-plus-v', () => new THREE.BoxGeometry(0.08, 0.04, 0.32));
  const plusH = new THREE.Mesh(barH, redMat);
  plusH.position.set(-0.35, 1.75, -0.6);
  const plusV = new THREE.Mesh(barV, redMat);
  plusV.position.set(-0.35, 1.75, -0.6);
  const minusH = new THREE.Mesh(barH, blueMat);
  minusH.position.set(-0.35, 1.75, 0.6);

  g.add(body, cap, tPos, tNeg, plusH, plusV, minusH);
  return g;
}

export interface SwitchVisual {
  group: THREE.Group;
  setClosed: (closed: boolean) => void;
}

export function createSwitchMesh(): SwitchVisual {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    getSharedGeometry('part-sw-base', () => new THREE.BoxGeometry(2.0, 0.3, 1.0)),
    getSharedMaterial('part-sw-base-mat', () => new THREE.MeshStandardMaterial({ color: 0x4a4238, roughness: 0.6 }))
  );
  base.position.y = 0.18;
  base.castShadow = true;

  const brassMat = getSharedMaterial('part-brass', () =>
    new THREE.MeshStandardMaterial({ color: 0xe9c46a, metalness: 0.72, roughness: 0.25 })
  );
  const postGeo = getSharedGeometry('part-sw-post', () => new THREE.BoxGeometry(0.22, 0.52, 0.32));
  const pL = new THREE.Mesh(postGeo, brassMat);
  pL.position.set(-0.65, 0.5, 0);
  const pR = new THREE.Mesh(postGeo, brassMat);
  pR.position.set(0.65, 0.5, 0);

  const pivot = new THREE.Group();
  pivot.position.set(-0.65, 0.66, 0);
  const blade = new THREE.Mesh(
    getSharedGeometry('part-sw-blade', () => new THREE.BoxGeometry(1.4, 0.1, 0.14)),
    brassMat
  );
  blade.position.x = 0.7;
  const handle = new THREE.Mesh(
    getSharedGeometry('part-sw-handle', () => new THREE.CylinderGeometry(0.17, 0.17, 0.52, 16)),
    getSharedMaterial('part-sw-red', () => new THREE.MeshStandardMaterial({ color: 0xe05a47, roughness: 0.35 }))
  );
  handle.rotation.z = Math.PI / 2;
  handle.position.set(1.45, 0.08, 0);
  pivot.add(blade, handle);

  g.add(base, pL, pR, pivot);

  return {
    group: g,
    setClosed: (closed: boolean) => {
      pivot.rotation.z = closed ? 0 : 0.68;
    }
  };
}

export interface ResistorVisual {
  group: THREE.Group;
  setOhms: (ohms: number) => void;
  setHot: (hot: boolean) => void;
  dispose: () => void;
}

export function createResistorMesh(initialOhms = 330): ResistorVisual {
  const g = new THREE.Group();
  const metalMat = getSharedMaterial('part-metal', () =>
    new THREE.MeshStandardMaterial({ color: 0xd8dee9, roughness: 0.25, metalness: 0.8 })
  );
  const lead = new THREE.Mesh(
    getSharedGeometry('part-res-lead', () => new THREE.CylinderGeometry(0.055, 0.055, 2.8, 10)),
    metalMat
  );
  lead.rotation.z = Math.PI / 2;
  lead.position.y = 0.65;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xf3d5a5,
    emissive: 0x000000,
    emissiveIntensity: 0,
    roughness: 0.48
  });
  const body = new THREE.Mesh(
    getSharedGeometry('part-res-body', () => new THREE.CylinderGeometry(0.32, 0.32, 1.45, 20)),
    bodyMat
  );
  body.rotation.z = Math.PI / 2;
  body.position.y = 0.65;
  body.castShadow = true;

  const bulbGeo = getSharedGeometry('part-res-bulb', () => new THREE.SphereGeometry(0.37, 16, 16));
  const bL = new THREE.Mesh(bulbGeo, bodyMat);
  bL.position.set(-0.7, 0.65, 0);
  const bR = new THREE.Mesh(bulbGeo, bodyMat);
  bR.position.set(0.7, 0.65, 0);

  const bandGeo = getSharedGeometry('part-res-band', () => new THREE.CylinderGeometry(0.34, 0.34, 0.13, 18));
  const colors = getResistorBandHex(initialOhms);
  const positions = [-0.45, -0.15, 0.15, 0.48];
  const bandMats: THREE.MeshStandardMaterial[] = [];

  positions.forEach((x, idx) => {
    const m = new THREE.MeshStandardMaterial({ color: colors[idx], roughness: 0.35, metalness: idx === 3 ? 0.6 : 0.1 });
    bandMats.push(m);
    const band = new THREE.Mesh(bandGeo, m);
    band.rotation.z = Math.PI / 2;
    band.position.set(x, 0.65, 0);
    g.add(band);
  });

  g.add(lead, body, bL, bR);

  return {
    group: g,
    setOhms: (ohms: number) => {
      const nextCols = getResistorBandHex(ohms);
      bandMats.forEach((m, i) => m.color.setHex(nextCols[i]));
    },
    setHot: (hot: boolean) => {
      bodyMat.emissive.setHex(hot ? 0xff4500 : 0x000000);
      bodyMat.emissiveIntensity = hot ? 0.9 : 0;
    },
    dispose: () => {
      bodyMat.dispose();
      bandMats.forEach((m) => m.dispose());
    }
  };
}

export interface LedVisual {
  group: THREE.Group;
  setState: (brightness: number, effect: 'none' | 'heat_glow' | 'smoke' | 'fuse_blow' | 'reverse_block') => void;
  updateSmoke: (dt: number) => boolean;
  dispose: () => void;
}

export function createLedMesh(hexColor = 0xe05a47): LedVisual {
  const g = new THREE.Group();
  const metalMat = getSharedMaterial('part-metal', () =>
    new THREE.MeshStandardMaterial({ color: 0xd8dee9, roughness: 0.25, metalness: 0.8 })
  );
  const legGeo = getSharedGeometry('part-led-leg', () => new THREE.CylinderGeometry(0.05, 0.05, 0.85, 10));
  const legA = new THREE.Mesh(legGeo, metalMat);
  legA.position.set(-0.26, 0.42, 0);
  const legC = new THREE.Mesh(legGeo, metalMat);
  legC.position.set(0.26, 0.42, 0);

  const domeMat = new THREE.MeshStandardMaterial({
    color: hexColor,
    emissive: hexColor,
    emissiveIntensity: 0.1,
    roughness: 0.18,
    transparent: true,
    opacity: 0.88
  });
  const flange = new THREE.Mesh(
    getSharedGeometry('part-led-flange', () => new THREE.CylinderGeometry(0.6, 0.62, 0.2, 24)),
    domeMat
  );
  flange.position.y = 0.88;
  const cyl = new THREE.Mesh(
    getSharedGeometry('part-led-cyl', () => new THREE.CylinderGeometry(0.52, 0.52, 0.72, 24)),
    domeMat
  );
  cyl.position.y = 1.32;
  cyl.castShadow = true;
  const top = new THREE.Mesh(
    getSharedGeometry('part-led-top', () => new THREE.SphereGeometry(0.52, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2)),
    domeMat
  );
  top.position.y = 1.68;

  const haloMat = new THREE.MeshBasicMaterial({
    color: hexColor,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const halo = new THREE.Mesh(
    getSharedGeometry('part-led-halo', () => new THREE.SphereGeometry(0.95, 18, 18)),
    haloMat
  );
  halo.position.y = 1.48;

  // Smoke puffs (3 spheres animated upward when effect === 'smoke')
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0x495057, transparent: true, opacity: 0 });
  const smokeGeo = getSharedGeometry('part-smoke-puff', () => new THREE.SphereGeometry(0.28, 12, 12));
  const puffs = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(smokeGeo, smokeMat);
    m.visible = false;
    g.add(m);
    return m;
  });

  g.add(legA, legC, flange, cyl, top, halo);

  let smoking = false;
  let smokeClock = 0;

  return {
    group: g,
    setState: (brightness, effect) => {
      smoking = effect === 'smoke';
      if (effect === 'smoke' || effect === 'heat_glow') {
        domeMat.color.setHex(0xff3300);
        domeMat.emissive.setHex(0xff5500);
        domeMat.emissiveIntensity = effect === 'smoke' ? 2.0 : 1.5;
        haloMat.color.setHex(0xff4400);
        haloMat.opacity = 0.42;
      } else {
        const b = Math.max(0, Math.min(1.4, brightness));
        domeMat.color.setHex(hexColor);
        domeMat.emissive.setHex(hexColor);
        domeMat.emissiveIntensity = 0.08 + b * 1.35;
        haloMat.color.setHex(hexColor);
        haloMat.opacity = b * 0.32;
      }
      puffs.forEach((p) => {
        p.visible = smoking;
      });
      if (!smoking) smokeMat.opacity = 0;
    },
    updateSmoke: (dt) => {
      if (!smoking) return false;
      smokeClock += dt;
      smokeMat.opacity = 0.55;
      puffs.forEach((p, idx) => {
        const phase = (smokeClock * 0.9 + idx * 0.33) % 1;
        p.position.set(Math.sin(phase * 5 + idx) * 0.22, 2.0 + phase * 1.9, Math.cos(phase * 4) * 0.14);
        const s = 0.65 + phase * 1.35;
        p.scale.set(s, s, s);
      });
      return true;
    },
    dispose: () => {
      domeMat.dispose();
      haloMat.dispose();
      smokeMat.dispose();
    }
  };
}

export interface WireVisual {
  mesh: THREE.Mesh;
  curve: THREE.QuadraticBezierCurve3;
  dispose: () => void;
}

export function createCurveWire(start: THREE.Vector3, end: THREE.Vector3, hexColor: number): WireVisual {
  const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  mid.y += 1.05;
  const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
  const geo = new THREE.TubeGeometry(curve, 22, 0.08, 10, false);
  const mat = new THREE.MeshStandardMaterial({ color: hexColor, roughness: 0.4 });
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
