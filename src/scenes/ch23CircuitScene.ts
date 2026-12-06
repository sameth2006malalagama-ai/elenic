// Procedural 3D Scenes for Chapters 2 & 3 (Lessons 4–9):
// Uses upgraded bevelled, labelled, lead-mounted models from partsFactory.ts scaled to fill the stage.
// Strictly obeys Rule 2 (DOM-free init/setParam/update/dispose) & Rule 4 (shared assets + disposal).

import * as THREE from 'three';
import type { LessonSceneModule, SceneContext } from './types.ts';
import { createWorkbenchBase, getSharedGeometry, getSharedMaterial } from './sharedAssets.ts';
import {
  createBatteryMesh,
  createCapacitorMesh,
  createCurveWire,
  createLedMesh,
  createPotentiometerMesh,
  createResistorMesh,
  createSwitchMesh,
  createTimerIcMesh,
  createTransistorMesh,
  type CapacitorVisual,
  type LedVisual,
  type PotentiometerVisual,
  type ResistorVisual,
  type SwitchVisual,
  type TransistorVisual,
  type WireVisual
} from './partsFactory.ts';
import type { FaultVisualEffect } from '../sim/types.ts';

export type Ch23Variant = 'capacitor' | 'potentiometer' | 'transistor' | 'logic-gates' | 'pwm-timer';

export class Ch23CircuitScene implements LessonSceneModule {
  public readonly id: string;
  private readonly variant: Ch23Variant;

  private ctx: SceneContext | null = null;
  private root: THREE.Group | null = null;
  private swA: SwitchVisual | null = null;
  private swB: SwitchVisual | null = null;
  private resistor: ResistorVisual | null = null;
  private led: LedVisual | null = null;
  private pot: PotentiometerVisual | null = null;
  private cap: CapacitorVisual | null = null;
  private bjt: TransistorVisual | null = null;
  private wires: WireVisual[] = [];
  private electronMesh: THREE.InstancedMesh | null = null;
  private readonly maxElectrons = 28;
  private electronPhase = 0;
  private currentMa = 0;
  private dutyCycle = 0.5;
  private pwmClock = 0;

  constructor(id: string, variant: Ch23Variant) {
    this.id = id;
    this.variant = variant;
  }

  public init(ctx: SceneContext): void {
    this.ctx = ctx;
    this.root = new THREE.Group();
    this.root.name = `scene-${this.id}`;
    this.root.add(createWorkbenchBase());

    const partScale = 1.24;

    const battery = createBatteryMesh();
    battery.position.set(-3.3, 0.1, 0.1);
    battery.scale.setScalar(partScale);
    battery.userData.partId = 'bat1';
    this.root.add(battery);

    const ledColor =
      this.variant === 'capacitor' || this.variant === 'potentiometer' ? 0xd98a2b : 0x2a9d8f;
    this.led = createLedMesh(ledColor);
    this.led.group.position.set(3.3, 0.1, 0.1);
    this.led.group.scale.setScalar(partScale);
    this.led.group.userData.partId = 'led1';
    this.root.add(this.led.group);

    const batPos = new THREE.Vector3(-2.1, 0.36, -0.62);
    const batNeg = new THREE.Vector3(-2.1, 0.36, 0.82);
    const ledAnode = new THREE.Vector3(2.94, 0.36, 0.1);
    const ledCathode = new THREE.Vector3(3.66, 0.36, 0.1);

    if (this.variant === 'capacitor') {
      this.swA = createSwitchMesh();
      this.swA.group.position.set(-1.1, 0.1, -1.65);
      this.swA.group.scale.setScalar(partScale);
      this.swA.group.userData.partId = 'sw1';
      this.root.add(this.swA.group);

      this.cap = createCapacitorMesh(true);
      this.cap.group.position.set(1.15, 0.1, -0.5);
      this.cap.group.scale.setScalar(partScale);
      this.cap.group.userData.partId = 'c1';
      this.root.add(this.cap.group);

      this.wires.push(
        createCurveWire(batPos, new THREE.Vector3(-2.45, 0.36, -1.65), 0xe05a47),
        createCurveWire(new THREE.Vector3(0.25, 0.36, -1.65), new THREE.Vector3(0.85, 0.36, -0.5), 0xd98a2b),
        createCurveWire(new THREE.Vector3(1.45, 0.36, -0.5), ledAnode, 0xd98a2b),
        createCurveWire(ledCathode, batNeg, 0x3d70b2)
      );
    } else if (this.variant === 'potentiometer') {
      this.pot = createPotentiometerMesh();
      this.pot.group.position.set(0, 0.1, -0.95);
      this.pot.group.scale.setScalar(partScale);
      this.pot.group.userData.partId = 'pot1';
      this.root.add(this.pot.group);

      this.wires.push(
        createCurveWire(batPos, new THREE.Vector3(-0.55, 0.36, 0.25), 0xe05a47),
        createCurveWire(new THREE.Vector3(0.55, 0.36, 0.25), ledAnode, 0xd98a2b),
        createCurveWire(ledCathode, batNeg, 0x3d70b2)
      );
    } else if (this.variant === 'transistor') {
      this.resistor = createResistorMesh(330);
      this.resistor.group.position.set(-0.9, 0.1, 1.35);
      this.resistor.group.scale.setScalar(partScale);
      this.resistor.group.userData.partId = 'r1';
      this.root.add(this.resistor.group);

      this.bjt = createTransistorMesh(true);
      this.bjt.group.position.set(0.65, 0.1, -0.65);
      this.bjt.group.scale.setScalar(partScale);
      this.bjt.group.userData.partId = 'q1';
      this.root.add(this.bjt.group);

      this.wires.push(
        createCurveWire(batPos, new THREE.Vector3(-2.55, 0.36, 1.35), 0x2a9d8f),
        createCurveWire(new THREE.Vector3(0.75, 0.36, 1.35), new THREE.Vector3(0.65, 0.36, -0.65), 0x2a9d8f),
        createCurveWire(new THREE.Vector3(1.15, 0.36, -0.65), ledAnode, 0xe05a47),
        createCurveWire(ledCathode, batNeg, 0x3d70b2)
      );
    } else if (this.variant === 'logic-gates') {
      this.swA = createSwitchMesh();
      this.swA.group.position.set(-1.35, 0.1, -1.55);
      this.swA.group.scale.setScalar(1.12);
      this.swA.group.userData.partId = 'sw1';
      this.swB = createSwitchMesh();
      this.swB.group.position.set(1.35, 0.1, -1.55);
      this.swB.group.scale.setScalar(1.12);
      this.swB.group.userData.partId = 'sw2';
      this.root.add(this.swA.group, this.swB.group);

      this.wires.push(
        createCurveWire(batPos, new THREE.Vector3(-2.6, 0.36, -1.55), 0xe05a47),
        createCurveWire(new THREE.Vector3(-0.1, 0.36, -1.55), new THREE.Vector3(0.1, 0.36, -1.55), 0xd98a2b),
        createCurveWire(new THREE.Vector3(2.6, 0.36, -1.55), ledAnode, 0x2a9d8f),
        createCurveWire(ledCathode, batNeg, 0x3d70b2)
      );
    } else {
      const icGroup = createTimerIcMesh();
      icGroup.position.set(0, 0.1, -0.7);
      icGroup.scale.setScalar(partScale);
      icGroup.userData.partId = 'ic1';
      this.root.add(icGroup);

      this.wires.push(
        createCurveWire(batPos, new THREE.Vector3(-1.3, 0.36, -0.7), 0xe05a47),
        createCurveWire(new THREE.Vector3(1.3, 0.36, -0.7), ledAnode, 0x2a9d8f),
        createCurveWire(ledCathode, batNeg, 0x3d70b2)
      );
    }

    this.wires.forEach((w) => this.root!.add(w.mesh));

    const eGeo = getSharedGeometry('electron-sphere', () => new THREE.SphereGeometry(0.14, 10, 10));
    const eMat = getSharedMaterial('electron-mat', () => new THREE.MeshBasicMaterial({ color: 0xffbe0b }));
    this.electronMesh = new THREE.InstancedMesh(eGeo, eMat, this.maxElectrons);
    this.electronMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.root.add(this.electronMesh);
    this.updateElectronPositions();

    ctx.scene.add(this.root);
    ctx.requestRender();
  }

  public setParam(name: string, value: number | boolean | string): void {
    if (name === 'switchClosed' && typeof value === 'boolean') {
      this.swA?.setClosed(value);
    } else if (name === 'switchBClosed' && typeof value === 'boolean') {
      this.swB?.setClosed(value);
    } else if (name === 'resistanceOhms' && typeof value === 'number') {
      this.resistor?.setOhms(value);
    } else if (name === 'resistorHeat' && typeof value === 'number') {
      this.resistor?.setHeatLevel(value);
    } else if (name === 'wiperPct' && typeof value === 'number') {
      this.pot?.setWiperPct(value);
    } else if (name === 'capChargeRatio' && typeof value === 'number') {
      this.cap?.setChargeRatio(value);
    } else if (name === 'baseDrivePct' && typeof value === 'number') {
      this.bjt?.setActive(value >= 45);
    } else if (name === 'dutyCyclePct' && typeof value === 'number') {
      this.dutyCycle = Math.max(0.05, Math.min(1, value / 100));
      if (this.variant === 'pwm-timer') {
        this.led?.setState(this.dutyCycle * 1.35, 'none', this.ctx?.lowPowerMode ?? false);
      }
    } else if (name === 'currentMa' && typeof value === 'number') {
      this.currentMa = Math.max(0, value);
      if (this.currentMa <= 0.1) this.updateElectronPositions();
    } else if (name === 'ledState' && typeof value === 'string') {
      const [bStr, effStr] = value.split(':');
      const brightness = this.variant === 'pwm-timer' ? this.dutyCycle * 1.35 : Number(bStr) || 0;
      this.led?.setState(brightness, (effStr as FaultVisualEffect) || 'none', this.ctx?.lowPowerMode ?? false);
    }
    this.ctx?.requestRender();
  }

  private updateElectronPositions(): void {
    if (!this.electronMesh || this.wires.length === 0) return;
    const dummy = new THREE.Object3D();
    const flowing = this.currentMa > 0.15;
    const activeCount = this.ctx?.lowPowerMode ? Math.floor(this.maxElectrons / 2) : this.maxElectrons;
    const particleScale = Math.min(1.35, 0.85 + this.currentMa / 45);
    for (let i = 0; i < this.maxElectrons; i++) {
      if (!flowing || i >= activeCount) {
        dummy.position.set(0, -20, 0);
        dummy.scale.set(0.001, 0.001, 0.001);
      } else {
        const wIdx = i % this.wires.length;
        const perWire = Math.ceil(activeCount / this.wires.length);
        const slot = Math.floor(i / this.wires.length);
        const t = (slot / perWire + this.electronPhase) % 1;
        dummy.position.copy(this.wires[wIdx].curve.getPointAt(t));
        dummy.scale.setScalar(particleScale);
      }
      dummy.updateMatrix();
      this.electronMesh.setMatrixAt(i, dummy.matrix);
    }
    this.electronMesh.instanceMatrix.needsUpdate = true;
  }

  public update(dt: number): boolean {
    if (!this.ctx) return false;
    let animating = this.led ? this.led.updateSmoke(dt, this.ctx.reducedMotion) : false;

    if (this.variant === 'pwm-timer') {
      if (this.ctx.reducedMotion) {
        this.led?.setState(this.dutyCycle * 1.35, 'none', this.ctx.lowPowerMode);
      } else if (this.currentMa > 0.15) {
        this.pwmClock = (this.pwmClock + dt * 3.8) % 1;
        const pulseOn = this.pwmClock < this.dutyCycle;
        // Blend duty-cycle perceived brightness with crisp pulse modulation
        const pulseLevel = pulseOn ? 0.55 + this.dutyCycle * 0.85 : this.dutyCycle * 0.28;
        this.led?.setState(pulseLevel, 'none', this.ctx.lowPowerMode);
        animating = true;
      }
    }

    if (this.ctx.reducedMotion) return animating;

    if (this.currentMa > 0.15) {
      const speed = Math.min(2.2, 0.08 + (this.currentMa / 20) * 0.65);
      this.electronPhase = (this.electronPhase + dt * speed) % 1;
      this.updateElectronPositions();
      return true;
    }

    return animating;
  }

  public dispose(): void {
    if (this.root && this.ctx) this.ctx.scene.remove(this.root);
    this.resistor?.dispose();
    this.led?.dispose();
    this.cap?.dispose();
    this.bjt?.dispose();
    this.wires.forEach((w) => w.dispose());
    this.electronMesh?.dispose();
    this.wires = [];
    this.swA = null;
    this.swB = null;
    this.resistor = null;
    this.led = null;
    this.pot = null;
    this.cap = null;
    this.bjt = null;
    this.electronMesh = null;
    this.root = null;
    this.ctx = null;
  }
}
