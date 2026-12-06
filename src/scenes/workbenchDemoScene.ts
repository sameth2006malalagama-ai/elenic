// Home Hero Showcase Scene: A live, glowing interactive 3D circuit on the Warm Dusk Lab workbench.
// Strictly obeys Rule 2 (init/setParam/update/dispose, zero DOM access) & Rule 4 (shared assets + disposal).

import * as THREE from 'three';
import type { LessonSceneModule, SceneContext } from './types.ts';
import { createWorkbenchBase, getSharedGeometry, getSharedMaterial } from './sharedAssets.ts';
import {
  createBatteryMesh,
  createCurveWire,
  createLedMesh,
  createResistorMesh,
  createSwitchMesh,
  type LedVisual,
  type ResistorVisual,
  type WireVisual
} from './partsFactory.ts';

export class WorkbenchDemoScene implements LessonSceneModule {
  public readonly id = 'workbench-demo';

  private ctx: SceneContext | null = null;
  private root: THREE.Group | null = null;
  private resistor: ResistorVisual | null = null;
  private led: LedVisual | null = null;
  private wires: WireVisual[] = [];
  private electronMesh: THREE.InstancedMesh | null = null;
  private readonly maxElectrons = 24;
  private phase = 0;

  public init(ctx: SceneContext): void {
    this.ctx = ctx;
    this.root = new THREE.Group();
    this.root.name = 'scene-workbench-demo';
    this.root.add(createWorkbenchBase());

    const scale = 1.26;

    const bat = createBatteryMesh();
    bat.position.set(-3.1, 0.1, 0.15);
    bat.scale.setScalar(scale);
    bat.userData.partId = 'bat1';
    this.root.add(bat);

    const sw = createSwitchMesh();
    sw.setClosed(true);
    sw.group.position.set(-0.95, 0.1, -1.6);
    sw.group.scale.setScalar(scale);
    sw.group.userData.partId = 'sw1';
    this.root.add(sw.group);

    this.resistor = createResistorMesh(330);
    this.resistor.group.position.set(1.45, 0.1, -1.35);
    this.resistor.group.scale.setScalar(scale);
    this.resistor.group.userData.partId = 'r1';
    this.root.add(this.resistor.group);

    this.led = createLedMesh(0xff7a3d);
    this.led.setState(1.05, 'none', ctx.lowPowerMode);
    this.led.group.position.set(3.15, 0.1, 0.15);
    this.led.group.scale.setScalar(scale);
    this.led.group.userData.partId = 'led1';
    this.root.add(this.led.group);

    const batPos = new THREE.Vector3(-3.1 + 1.04 * scale, 0.28, 0.15 - 0.58 * scale);
    const batNeg = new THREE.Vector3(-3.1 + 1.04 * scale, 0.28, 0.15 + 0.58 * scale);
    const swIn = new THREE.Vector3(-0.95 - 1.14 * scale, 0.28, -1.6);
    const swOut = new THREE.Vector3(-0.95 + 1.14 * scale, 0.28, -1.6);
    const rA = new THREE.Vector3(1.45 - 1.4 * scale, 0.28, -1.35);
    const rB = new THREE.Vector3(1.45 + 1.4 * scale, 0.28, -1.35);
    const ledA = new THREE.Vector3(3.15 - 0.3 * scale, 0.28, 0.15);
    const ledC = new THREE.Vector3(3.15 + 0.28 * scale, 0.28, 0.15);

    this.wires.push(
      createCurveWire(batPos, swIn, 0xe05a47),
      createCurveWire(swOut, rA, 0xe05a47),
      createCurveWire(rB, ledA, 0xffb347),
      createCurveWire(ledC, batNeg, 0x3d70b2)
    );
    this.wires.forEach((w) => this.root!.add(w.mesh));

    const eGeo = getSharedGeometry('electron-sphere', () => new THREE.SphereGeometry(0.14, 10, 10));
    const eMat = getSharedMaterial('electron-mat', () => new THREE.MeshBasicMaterial({ color: 0xffbe0b }));
    this.electronMesh = new THREE.InstancedMesh(eGeo, eMat, this.maxElectrons);
    this.electronMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.root.add(this.electronMesh);
    this.syncElectrons();

    ctx.scene.add(this.root);
    ctx.requestRender();
  }

  private syncElectrons(): void {
    if (!this.electronMesh || this.wires.length === 0) return;
    const dummy = new THREE.Object3D();
    const active = this.ctx?.lowPowerMode ? 12 : this.maxElectrons;
    for (let i = 0; i < this.maxElectrons; i++) {
      if (i >= active) {
        dummy.position.set(0, -20, 0);
        dummy.scale.setScalar(0.001);
      } else {
        const wIdx = i % this.wires.length;
        const perWire = Math.ceil(active / this.wires.length);
        const slot = Math.floor(i / this.wires.length);
        const t = (slot / perWire + this.phase) % 1;
        dummy.position.copy(this.wires[wIdx].curve.getPointAt(t));
        dummy.scale.setScalar(1.05);
      }
      dummy.updateMatrix();
      this.electronMesh.setMatrixAt(i, dummy.matrix);
    }
    this.electronMesh.instanceMatrix.needsUpdate = true;
  }

  public setParam(_name: string, _value: number | boolean | string): void {
    this.ctx?.requestRender();
  }

  public update(dt: number): boolean {
    if (!this.ctx || this.ctx.reducedMotion) {
      return false;
    }
    this.phase = (this.phase + dt * 0.42) % 1;
    this.syncElectrons();
    return true;
  }

  public dispose(): void {
    if (this.root && this.ctx) {
      this.ctx.scene.remove(this.root);
    }
    this.resistor?.dispose();
    this.led?.dispose();
    this.wires.forEach((w) => w.dispose());
    this.electronMesh?.dispose();
    this.wires = [];
    this.resistor = null;
    this.led = null;
    this.electronMesh = null;
    this.root = null;
    this.ctx = null;
  }
}
