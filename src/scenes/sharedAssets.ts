// Rule 4: Shared geometries/materials/textures pool + instancing for 60fps on mid-range phones.
// Provides bevelled geometry helpers, canvas-texture printed labels, and soft contact shadows.

import * as THREE from 'three';

const geometries = new Map<string, THREE.BufferGeometry>();
const materials = new Map<string, THREE.Material>();
const textures = new Map<string, THREE.Texture>();

export function getSharedGeometry(key: string, create: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let geo = geometries.get(key);
  if (!geo) {
    geo = create();
    geometries.set(key, geo);
  }
  return geo;
}

export function getSharedMaterial<T extends THREE.Material>(key: string, create: () => T): T {
  let mat = materials.get(key) as T | undefined;
  if (!mat) {
    mat = create();
    materials.set(key, mat);
  }
  return mat;
}

export function getSharedTexture(key: string, create: () => THREE.Texture): THREE.Texture {
  let tex = textures.get(key);
  if (!tex) {
    tex = create();
    textures.set(key, tex);
  }
  return tex;
}

/**
 * Generates a cached, high-DPI procedural CanvasTexture for crisp printed component labels.
 * Safe in headless/SSR environments (returns an empty DataTexture if document is unavailable).
 */
export function getCanvasLabelTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.Texture {
  return getSharedTexture(`canvas:${key}`, () => {
    if (typeof document === 'undefined') {
      return new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      draw(ctx, width, height);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  });
}

/**
 * Creates a bevelled, rounded-edge box geometry centered at origin.
 */
export function createRoundedBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius: number,
  smoothness = 3
): THREE.BufferGeometry {
  const r = Math.min(radius, width * 0.45, height * 0.45, depth * 0.45);
  const eps = 0.00001;
  const rr = Math.max(eps, r - eps);
  const w = Math.max(eps, width - r * 2);
  const h = Math.max(eps, height - r * 2);

  const shape = new THREE.Shape();
  shape.absarc(-w / 2, -h / 2, rr, Math.PI, Math.PI * 1.5, false);
  shape.absarc(w / 2, -h / 2, rr, Math.PI * 1.5, Math.PI * 2, false);
  shape.absarc(w / 2, h / 2, rr, 0, Math.PI * 0.5, false);
  shape.absarc(-w / 2, h / 2, rr, Math.PI * 0.5, Math.PI, false);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(eps, depth - r * 2),
    bevelEnabled: true,
    bevelSegments: smoothness,
    steps: 1,
    bevelSize: rr,
    bevelThickness: r,
    curveSegments: smoothness
  });
  geo.center();
  return geo;
}

/**
 * Shared soft radial contact shadow plane placed underneath each component on the workbench.
 * Uses a single shared geometry and shared radial-gradient CanvasTexture (0 extra allocations).
 */
export function createContactShadow(radiusX: number, radiusZ = radiusX, y = 0.015): THREE.Mesh {
  const geo = getSharedGeometry('contact-shadow-plane', () => {
    const g = new THREE.PlaneGeometry(2, 2);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  const mat = getSharedMaterial('contact-shadow-mat', () => {
    const tex = getCanvasLabelTexture('soft-contact-shadow', 128, 128, (ctx, w, h) => {
      const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.08, w / 2, h / 2, w * 0.5);
      grad.addColorStop(0, 'rgba(34, 24, 14, 0.42)');
      grad.addColorStop(0.55, 'rgba(34, 24, 14, 0.18)');
      grad.addColorStop(1, 'rgba(34, 24, 14, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    });
    return new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });
  });

  const shadow = new THREE.Mesh(geo, mat);
  shadow.scale.set(radiusX, 1, radiusZ);
  shadow.position.y = y;
  shadow.renderOrder = 1;
  return shadow;
}

export function createWorkbenchBase(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'workbench-base';

  // Bevelled warm wooden tray (compact proportions so components fill the stage)
  const woodGeo = getSharedGeometry('bench-wood-bevel', () =>
    createRoundedBoxGeometry(11.4, 0.56, 7.4, 0.16, 3)
  );
  const woodMat = getSharedMaterial('bench-wood-mat', () =>
    new THREE.MeshStandardMaterial({ color: 0xe6d4bc, roughness: 0.78, metalness: 0.04 })
  );
  const wood = new THREE.Mesh(woodGeo, woodMat);
  wood.position.y = -0.3;
  wood.receiveShadow = true;
  group.add(wood);

  // Bevelled warm cream breadboard plate
  const plateGeo = getSharedGeometry('bench-plate-bevel', () =>
    createRoundedBoxGeometry(10.6, 0.22, 6.6, 0.08, 2)
  );
  const plateMat = getSharedMaterial('bench-plate-mat', () =>
    new THREE.MeshStandardMaterial({ color: 0xfffaf2, roughness: 0.64, metalness: 0.02 })
  );
  const plate = new THREE.Mesh(plateGeo, plateMat);
  plate.position.y = -0.02;
  plate.receiveShadow = true;
  group.add(plate);

  // Power rails (+ red, - blue)
  const railGeo = getSharedGeometry('bench-rail-v2', () => new THREE.BoxGeometry(9.6, 0.02, 0.09));
  const redRail = new THREE.Mesh(
    railGeo,
    getSharedMaterial('rail-red', () => new THREE.MeshBasicMaterial({ color: 0xe05a47 }))
  );
  redRail.position.set(0, 0.095, -2.85);

  const blueRail = new THREE.Mesh(
    railGeo,
    getSharedMaterial('rail-blue', () => new THREE.MeshBasicMaterial({ color: 0x3d70b2 }))
  );
  blueRail.position.set(0, 0.095, 2.85);
  group.add(redRail, blueRail);

  // Instanced breadboard socket holes (single draw call)
  const dotGeo = getSharedGeometry('bench-dot', () => new THREE.CylinderGeometry(0.055, 0.055, 0.02, 8));
  const dotMat = getSharedMaterial('bench-dot-mat', () => new THREE.MeshBasicMaterial({ color: 0xd8cbb8 }));
  const cols = 15;
  const rows = 9;
  const holes = new THREE.InstancedMesh(dotGeo, dotMat, cols * rows);
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      dummy.position.set((c - (cols - 1) / 2) * 0.64, 0.095, (r - (rows - 1) / 2) * 0.58);
      dummy.updateMatrix();
      holes.setMatrixAt(idx++, dummy.matrix);
    }
  }
  holes.instanceMatrix.needsUpdate = true;
  group.add(holes);

  return group;
}

export function disposeAllSharedResources(): void {
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  textures.forEach((t) => t.dispose());
  geometries.clear();
  materials.clear();
  textures.clear();
}
