// Rule 4: Shared geometries/materials pool + instancing for 60fps on mid-range phones.
// Pure Three.js — never touches the DOM.

import * as THREE from 'three';

const geometries = new Map<string, THREE.BufferGeometry>();
const materials = new Map<string, THREE.Material>();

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

export function createWorkbenchBase(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'workbench-base';

  const woodGeo = getSharedGeometry('bench-wood', () => new THREE.BoxGeometry(14.8, 0.55, 9.6));
  const woodMat = getSharedMaterial('bench-wood-mat', () =>
    new THREE.MeshStandardMaterial({ color: 0xeadbc5, roughness: 0.78, metalness: 0.04 })
  );
  const wood = new THREE.Mesh(woodGeo, woodMat);
  wood.position.y = -0.32;
  wood.receiveShadow = true;
  group.add(wood);

  const plateGeo = getSharedGeometry('bench-plate', () => new THREE.BoxGeometry(13.9, 0.2, 8.7));
  const plateMat = getSharedMaterial('bench-plate-mat', () =>
    new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.62, metalness: 0.02 })
  );
  const plate = new THREE.Mesh(plateGeo, plateMat);
  plate.position.y = -0.02;
  plate.receiveShadow = true;
  group.add(plate);

  // Power rails (+ red, - blue)
  const railGeo = getSharedGeometry('bench-rail', () => new THREE.BoxGeometry(12.6, 0.02, 0.1));
  const redRail = new THREE.Mesh(
    railGeo,
    getSharedMaterial('rail-red', () => new THREE.MeshBasicMaterial({ color: 0xe05a47 }))
  );
  redRail.position.set(0, 0.09, -3.7);

  const blueRail = new THREE.Mesh(
    railGeo,
    getSharedMaterial('rail-blue', () => new THREE.MeshBasicMaterial({ color: 0x3d70b2 }))
  );
  blueRail.position.set(0, 0.09, 3.7);
  group.add(redRail, blueRail);

  // Instanced breadboard socket holes (single draw call)
  const dotGeo = getSharedGeometry('bench-dot', () => new THREE.CylinderGeometry(0.06, 0.06, 0.02, 8));
  const dotMat = getSharedMaterial('bench-dot-mat', () => new THREE.MeshBasicMaterial({ color: 0xd8cbb8 }));
  const cols = 19;
  const rows = 11;
  const holes = new THREE.InstancedMesh(dotGeo, dotMat, cols * rows);
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      dummy.position.set((c - (cols - 1) / 2) * 0.65, 0.09, (r - (rows - 1) / 2) * 0.62);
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
  geometries.clear();
  materials.clear();
}
