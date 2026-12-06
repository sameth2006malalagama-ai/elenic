// Step 1 Demo Scene: A rounded illustrated cube resting on the warm toy workbench.
// Strictly obeys Rule 2 (init/setParam/update/dispose, zero DOM access) & Rule 4 (shared assets + disposal).

import * as THREE from 'three';
import type { LessonSceneModule, SceneContext } from './types.ts';
import { createWorkbenchBase, getSharedGeometry, getSharedMaterial } from './sharedAssets.ts';

function createRoundedBoxGeometry(width: number, height: number, depth: number, radius: number, smoothness = 4): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const eps = 0.00001;
  const r = radius - eps;
  const w = width - radius * 2;
  const h = height - radius * 2;

  shape.absarc(-w / 2, -h / 2, r, Math.PI, Math.PI * 1.5, false);
  shape.absarc(w / 2, -h / 2, r, Math.PI * 1.5, Math.PI * 2, false);
  shape.absarc(w / 2, h / 2, r, 0, Math.PI * 0.5, false);
  shape.absarc(-w / 2, h / 2, r, Math.PI * 0.5, Math.PI, false);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depth - radius * 2,
    bevelEnabled: true,
    bevelSegments: smoothness * 2,
    steps: 1,
    bevelSize: r,
    bevelThickness: radius,
    curveSegments: smoothness
  });
  geo.center();
  return geo;
}

export class WorkbenchDemoScene implements LessonSceneModule {
  public readonly id = 'workbench-demo';

  private ctx: SceneContext | null = null;
  private root: THREE.Group | null = null;
  private cube: THREE.Mesh | null = null;
  private cubeMat: THREE.MeshStandardMaterial | null = null;
  private elapsed = 0;

  public init(ctx: SceneContext): void {
    this.ctx = ctx;
    this.root = new THREE.Group();
    this.root.name = 'scene-workbench-demo';

    // Warm cream toy workbench board
    this.root.add(createWorkbenchBase());

    // Rounded illustrated demo cube on the workbench
    const roundedGeo = getSharedGeometry('demo-rounded-cube', () =>
      createRoundedBoxGeometry(2.2, 2.2, 2.2, 0.36, 4)
    );
    this.cubeMat = new THREE.MeshStandardMaterial({
      color: 0xe05a47,
      roughness: 0.35,
      metalness: 0.08
    });

    this.cube = new THREE.Mesh(roundedGeo, this.cubeMat);
    this.cube.position.set(0, 1.35, 0);
    this.cube.castShadow = true;
    this.cube.receiveShadow = true;

    // Subtle brass accent stud on top face for orientation readability
    const stud = new THREE.Mesh(
      getSharedGeometry('demo-cube-stud', () => new THREE.CylinderGeometry(0.42, 0.46, 0.24, 24)),
      getSharedMaterial('demo-brass-mat', () =>
        new THREE.MeshStandardMaterial({ color: 0xe9c46a, roughness: 0.28, metalness: 0.65 })
      )
    );
    stud.position.y = 1.16;
    stud.castShadow = true;
    this.cube.add(stud);

    this.root.add(this.cube);
    ctx.scene.add(this.root);
    ctx.requestRender();
  }

  public setParam(name: string, value: number | boolean | string): void {
    if (name === 'accentColor' && typeof value === 'string' && this.cubeMat) {
      this.cubeMat.color.set(value);
      this.ctx?.requestRender();
    }
  }

  public update(dt: number): boolean {
    if (!this.ctx || !this.cube || this.ctx.reducedMotion) {
      return false; // Render-on-demand: sleep when reducedMotion is enabled
    }
    this.elapsed += dt;
    this.cube.position.y = 1.35 + Math.sin(this.elapsed * 1.8) * 0.08;
    this.cube.rotation.y = Math.sin(this.elapsed * 0.7) * 0.28;
    return true;
  }

  public dispose(): void {
    if (this.root && this.ctx) {
      this.ctx.scene.remove(this.root);
    }
    this.cubeMat?.dispose();
    this.cubeMat = null;
    this.cube = null;
    this.root = null;
    this.ctx = null;
  }
}
