// DOM-free 3D Component Showcase Scene for the Components Page & Side-by-Side Compare Table
// Displays every upgraded procedural component hero-scaled on a warm display turntable.

import * as THREE from 'three';
import type { LessonSceneModule, SceneContext } from './types.ts';
import { createWorkbenchBase, getSharedGeometry, getSharedMaterial } from './sharedAssets.ts';
import {
  createBatteryMesh,
  createBuzzerMesh,
  createCapacitorMesh,
  createDcMotorMesh,
  createFuseMesh,
  createLdrMesh,
  createLedMesh,
  createPotentiometerMesh,
  createResistorMesh,
  createSwitchMesh,
  createTransistorMesh
} from './partsFactory.ts';

export class ComponentShowcaseScene implements LessonSceneModule {
  public readonly id = 'component-showcase';

  private ctx: SceneContext | null = null;
  private root: THREE.Group | null = null;
  private turntable: THREE.Group | null = null;
  private ownedDisposables: (() => void)[] = [];
  private activeCompId = 'battery-9v';

  public init(ctx: SceneContext): void {
    this.ctx = ctx;
    this.root = new THREE.Group();
    this.root.name = 'scene-component-showcase';
    this.root.add(createWorkbenchBase());

    // Circular display turntable pad
    const pad = new THREE.Mesh(
      getSharedGeometry('showcase-pad', () => new THREE.CylinderGeometry(2.5, 2.7, 0.22, 32)),
      getSharedMaterial('showcase-pad-mat', () =>
        new THREE.MeshStandardMaterial({ color: 0xf3eadb, roughness: 0.55 })
      )
    );
    pad.position.y = 0.14;
    pad.receiveShadow = true;
    this.root.add(pad);

    this.turntable = new THREE.Group();
    this.turntable.position.set(0, 0.25, 0);
    this.root.add(this.turntable);

    this.mountComponent(this.activeCompId);
    ctx.scene.add(this.root);
    ctx.requestRender();
  }

  public setParam(name: string, value: number | boolean | string): void {
    if (name === 'componentId' && typeof value === 'string' && value !== this.activeCompId) {
      this.activeCompId = value;
      this.mountComponent(value);
      this.ctx?.requestRender();
    }
  }

  private clearTurntable(): void {
    this.turntable?.clear();
    this.ownedDisposables.forEach((fn) => fn());
    this.ownedDisposables = [];
  }

  private mountComponent(compId: string): void {
    if (!this.turntable) return;
    this.clearTurntable();
    this.turntable.rotation.y = 0;

    let wrapper = new THREE.Group();

    if (compId === 'battery-9v') {
      wrapper = createBatteryMesh();
    } else if (compId === 'resistor-axial') {
      const rv = createResistorMesh(330);
      this.ownedDisposables.push(() => rv.dispose());
      wrapper = rv.group;
    } else if (compId === 'led-5mm') {
      const lv = createLedMesh(0xe05a47);
      lv.setState(0.95, 'none');
      this.ownedDisposables.push(() => lv.dispose());
      wrapper = lv.group;
    } else if (compId === 'switch-spst') {
      const sv = createSwitchMesh();
      sv.setClosed(true);
      wrapper = sv.group;
    } else if (compId === 'dc-motor') {
      wrapper = createDcMotorMesh().group;
    } else if (compId === 'fuse-glass') {
      const fv = createFuseMesh();
      this.ownedDisposables.push(() => fv.dispose());
      wrapper = fv.group;
    } else if (compId === 'capacitor-elec') {
      const cv = createCapacitorMesh(false);
      this.ownedDisposables.push(() => cv.dispose());
      wrapper = cv.group;
    } else if (compId === 'ldr-sensor') {
      wrapper = createLdrMesh();
    } else if (compId === 'piezo-buzzer') {
      wrapper = createBuzzerMesh();
    } else if (compId === 'potentiometer-10k') {
      wrapper = createPotentiometerMesh().group;
    } else if (compId === 'transistor-npn') {
      const tv = createTransistorMesh(false);
      this.ownedDisposables.push(() => tv.dispose());
      wrapper = tv.group;
    } else {
      wrapper = createBatteryMesh();
    }

    // Hero scale so the single showcased component fills the stage nicely
    wrapper.scale.setScalar(1.68);
    this.turntable.add(wrapper);
  }

  public update(dt: number): boolean {
    if (!this.ctx || !this.turntable || this.ctx.reducedMotion) {
      return false;
    }
    this.turntable.rotation.y += dt * 0.55;
    return true;
  }

  public dispose(): void {
    this.clearTurntable();
    if (this.root && this.ctx) {
      this.ctx.scene.remove(this.root);
    }
    this.turntable = null;
    this.root = null;
    this.ctx = null;
  }
}
