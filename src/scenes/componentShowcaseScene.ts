// DOM-free 3D Component Showcase Scene for the Components Page & Side-by-Side Compare Table
// Reuses procedural 3D hardware builders, rotates gently on a pedestal (respecting reducedMotion), and disposes cleanly.

import * as THREE from 'three';
import type { LessonSceneModule, SceneContext } from './types.ts';
import { createWorkbenchBase, getSharedGeometry, getSharedMaterial } from './sharedAssets.ts';
import { createBatteryMesh, createLedMesh, createResistorMesh, createSwitchMesh } from './partsFactory.ts';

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
      getSharedGeometry('showcase-pad', () => new THREE.CylinderGeometry(2.3, 2.5, 0.22, 32)),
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
      const body = new THREE.Mesh(
        getSharedGeometry('sc-mot-body', () => new THREE.CylinderGeometry(0.85, 0.85, 1.8, 24)),
        getSharedMaterial('sc-mot-steel', () => new THREE.MeshStandardMaterial({ color: 0x6c757d, metalness: 0.65, roughness: 0.35 }))
      );
      body.position.y = 1.0;
      body.castShadow = true;
      const bladeGeo = getSharedGeometry('sc-mot-blade', () => new THREE.BoxGeometry(1.4, 0.08, 0.32));
      const bladeMat = getSharedMaterial('sc-mot-blade-mat', () => new THREE.MeshStandardMaterial({ color: 0x3d70b2, roughness: 0.3 }));
      for (let i = 0; i < 3; i++) {
        const piv = new THREE.Group();
        piv.position.y = 2.05;
        piv.rotation.y = (i * Math.PI * 2) / 3;
        const b = new THREE.Mesh(bladeGeo, bladeMat);
        b.position.x = 0.7;
        piv.add(b);
        wrapper.add(piv);
      }
      wrapper.add(body);
    } else if (compId === 'fuse-glass') {
      const glass = new THREE.Mesh(
        getSharedGeometry('sc-fuse-glass', () => new THREE.CylinderGeometry(0.35, 0.35, 2.0, 20)),
        getSharedMaterial('sc-fuse-mat', () => new THREE.MeshStandardMaterial({ color: 0xe9ecef, transparent: true, opacity: 0.78 }))
      );
      glass.rotation.z = Math.PI / 2;
      glass.position.y = 0.85;
      wrapper.add(glass);
    } else {
      const color =
        compId === 'ldr-sensor'
          ? 0xf4a261
          : compId === 'piezo-buzzer'
          ? 0x22252a
          : 0x264653;
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.15 });
      this.ownedDisposables.push(() => mat.dispose());
      const cyl = new THREE.Mesh(
        getSharedGeometry('sc-gen-cyl', () => new THREE.CylinderGeometry(0.8, 0.8, 1.45, 24)),
        mat
      );
      cyl.position.y = 0.85;
      cyl.castShadow = true;
      wrapper.add(cyl);
    }

    wrapper.scale.set(1.25, 1.25, 1.25);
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
