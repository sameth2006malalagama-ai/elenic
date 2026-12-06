// Procedural 3D Scenes for Chapters 2 & 3 (Lessons 4–9):
// - Lesson 4: LED Protection (Ch1CircuitScene with overload smoke)
// - Lesson 5: Capacitor Bank (cylindrical capacitor with live charge level strip)
// - Lesson 6: Voltage Divider / Potentiometer Dimmer (rotatable knob)
// - Lesson 7: NPN Transistor Amplifier/Switch (TO-92 3-pin package with saturation glow ring)
// - Lesson 8: Switch Logic AND/OR Gates (dual pivoting knife switches)
// - Lesson 9: PWM & Timers (timer IC pulsing LED at duty cycle)
// Strictly obeys Rule 2 (DOM-free init/setParam/update/dispose) & Rule 4 (shared assets + disposal).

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
  type SwitchVisual,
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
  private potKnob: THREE.Group | null = null;
  private capMeter: THREE.Mesh | null = null;
  private bjtRingMat: THREE.MeshStandardMaterial | null = null;
  private wires: WireVisual[] = [];
  private ownedMaterials: THREE.Material[] = [];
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

    const battery = createBatteryMesh();
    battery.position.set(-4.3, 0.1, 0);
    battery.userData = { partId: 'bat1' };
    this.root.add(battery);

    const ledColor =
      this.variant === 'capacitor' || this.variant === 'potentiometer' ? 0xd98a2b : 0x2a9d8f;
    this.led = createLedMesh(ledColor);
    this.led.group.position.set(4.3, 0.1, 0);
    this.led.group.userData = { partId: 'led1' };
    this.root.add(this.led.group);

    const batPos = new THREE.Vector3(-3.2, 0.4, -0.6);
    const batNeg = new THREE.Vector3(-3.2, 0.4, 0.6);
    const ledAnode = new THREE.Vector3(4.0, 0.4, 0);
    const ledCathode = new THREE.Vector3(4.6, 0.4, 0);

    if (this.variant === 'capacitor') {
      this.swA = createSwitchMesh();
      this.swA.group.position.set(-1.5, 0.1, -2.0);
      this.swA.group.userData = { partId: 'sw1' };
      this.root.add(this.swA.group);

      // Electrolytic Capacitor Cylinder with Charge Level Strip
      const capGroup = new THREE.Group();
      capGroup.position.set(1.2, 0.1, -0.6);
      capGroup.userData = { partId: 'c1' };
      const can = new THREE.Mesh(
        getSharedGeometry('ch2-cap-can', () => new THREE.CylinderGeometry(0.7, 0.7, 1.75, 24)),
        getSharedMaterial('ch2-cap-blue', () => new THREE.MeshStandardMaterial({ color: 0x264653, roughness: 0.35 }))
      );
      can.position.y = 1.05;
      can.castShadow = true;
      const meterMat = new THREE.MeshStandardMaterial({
        color: 0x2a9d8f,
        emissive: 0x2a9d8f,
        emissiveIntensity: 0.8
      });
      this.ownedMaterials.push(meterMat);
      this.capMeter = new THREE.Mesh(
        getSharedGeometry('ch2-cap-meter', () => new THREE.BoxGeometry(0.28, 1.35, 0.14)),
        meterMat
      );
      this.capMeter.position.set(0, 1.05, 0.66);
      capGroup.add(can, this.capMeter);
      this.root.add(capGroup);

      this.wires.push(
        createCurveWire(batPos, new THREE.Vector3(-2.5, 0.4, -2.0), 0xe05a47),
        createCurveWire(new THREE.Vector3(-0.5, 0.4, -2.0), new THREE.Vector3(0.5, 0.4, -0.6), 0xd98a2b),
        createCurveWire(new THREE.Vector3(1.9, 0.4, -0.6), ledAnode, 0xd98a2b),
        createCurveWire(ledCathode, batNeg, 0x3d70b2)
      );
    } else if (this.variant === 'potentiometer') {
      const potGroup = new THREE.Group();
      potGroup.position.set(0, 0.1, -1.0);
      potGroup.userData = { partId: 'pot1' };
      const base = new THREE.Mesh(
        getSharedGeometry('ch2-pot-base', () => new THREE.CylinderGeometry(0.95, 0.95, 0.55, 24)),
        getSharedMaterial('ch2-pot-blue', () => new THREE.MeshStandardMaterial({ color: 0x3d70b2, roughness: 0.4 }))
      );
      base.position.y = 0.4;
      base.castShadow = true;

      this.potKnob = new THREE.Group();
      this.potKnob.position.y = 0.92;
      const knob = new THREE.Mesh(
        getSharedGeometry('ch2-pot-knob', () => new THREE.CylinderGeometry(0.65, 0.72, 0.65, 24)),
        getSharedMaterial('ch2-pot-amber', () => new THREE.MeshStandardMaterial({ color: 0xd98a2b, roughness: 0.35 }))
      );
      const ptr = new THREE.Mesh(
        getSharedGeometry('ch2-pot-ptr', () => new THREE.BoxGeometry(0.14, 0.12, 0.55)),
        getSharedMaterial('ch2-white', () => new THREE.MeshBasicMaterial({ color: 0xffffff }))
      );
      ptr.position.set(0, 0.33, 0.22);
      this.potKnob.add(knob, ptr);
      potGroup.add(base, this.potKnob);
      this.root.add(potGroup);

      this.wires.push(
        createCurveWire(batPos, new THREE.Vector3(-1.0, 0.4, -1.0), 0xe05a47),
        createCurveWire(new THREE.Vector3(1.0, 0.4, -1.0), ledAnode, 0xd98a2b),
        createCurveWire(ledCathode, batNeg, 0x3d70b2)
      );
    } else if (this.variant === 'transistor') {
      this.resistor = createResistorMesh(330);
      this.resistor.group.position.set(-1.3, 0.1, 1.5);
      this.resistor.group.userData = { partId: 'r1' };
      this.root.add(this.resistor.group);

      const bjt = new THREE.Group();
      bjt.position.set(0.6, 0.1, -0.5);
      bjt.userData = { partId: 'q1' };
      const body = new THREE.Mesh(
        getSharedGeometry('ch3-bjt-body', () => new THREE.CylinderGeometry(0.62, 0.62, 1.2, 20)),
        getSharedMaterial('ch3-bjt-dark', () => new THREE.MeshStandardMaterial({ color: 0x2b2d42, roughness: 0.4 }))
      );
      body.position.y = 1.1;
      body.castShadow = true;
      this.bjtRingMat = new THREE.MeshStandardMaterial({
        color: 0x2a9d8f,
        emissive: 0x2a9d8f,
        emissiveIntensity: 0.3
      });
      this.ownedMaterials.push(this.bjtRingMat);
      const ring = new THREE.Mesh(
        getSharedGeometry('ch3-bjt-ring', () => new THREE.TorusGeometry(0.66, 0.07, 12, 24)),
        this.bjtRingMat
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 1.1;
      bjt.add(body, ring);
      this.root.add(bjt);

      this.wires.push(
        createCurveWire(batPos, new THREE.Vector3(-2.4, 0.4, 1.5), 0x2a9d8f),
        createCurveWire(new THREE.Vector3(-0.2, 0.4, 1.5), new THREE.Vector3(0.6, 0.4, 0.1), 0x2a9d8f),
        createCurveWire(new THREE.Vector3(1.3, 0.4, -0.5), ledAnode, 0xe05a47),
        createCurveWire(ledCathode, batNeg, 0x3d70b2)
      );
    } else if (this.variant === 'logic-gates') {
      this.swA = createSwitchMesh();
      this.swA.group.position.set(-1.3, 0.1, -1.8);
      this.swA.group.userData = { partId: 'sw1' };
      this.swB = createSwitchMesh();
      this.swB.group.position.set(1.5, 0.1, -1.8);
      this.swB.group.userData = { partId: 'sw2' };
      this.root.add(this.swA.group, this.swB.group);

      this.wires.push(
        createCurveWire(batPos, new THREE.Vector3(-2.3, 0.4, -1.8), 0xe05a47),
        createCurveWire(new THREE.Vector3(-0.3, 0.4, -1.8), new THREE.Vector3(0.5, 0.4, -1.8), 0xd98a2b),
        createCurveWire(new THREE.Vector3(2.5, 0.4, -1.8), ledAnode, 0x2a9d8f),
        createCurveWire(ledCathode, batNeg, 0x3d70b2)
      );
    } else {
      // PWM 555 Timer IC Chip Block
      const icGroup = new THREE.Group();
      icGroup.position.set(0, 0.1, -0.8);
      icGroup.userData = { partId: 'ic1' };
      const ic = new THREE.Mesh(
        getSharedGeometry('ch3-ic-body', () => new THREE.BoxGeometry(2.3, 0.65, 1.5)),
        getSharedMaterial('ch3-bjt-dark', () => new THREE.MeshStandardMaterial({ color: 0x2b2d42, roughness: 0.4 }))
      );
      ic.position.y = 0.55;
      ic.castShadow = true;
      icGroup.add(ic);
      this.root.add(icGroup);

      this.wires.push(
        createCurveWire(batPos, new THREE.Vector3(-1.2, 0.4, -0.8), 0xe05a47),
        createCurveWire(new THREE.Vector3(1.2, 0.4, -0.8), ledAnode, 0x2a9d8f),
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
    } else if (name === 'wiperPct' && typeof value === 'number' && this.potKnob) {
      this.potKnob.rotation.y = (0.5 - value / 100) * Math.PI * 1.5;
    } else if (name === 'capChargeRatio' && typeof value === 'number' && this.capMeter) {
      const r = Math.max(0.08, Math.min(1, value));
      this.capMeter.scale.y = r;
      this.capMeter.position.y = 0.42 + (1.35 * r) / 2;
    } else if (name === 'baseDrivePct' && typeof value === 'number' && this.bjtRingMat) {
      this.bjtRingMat.emissiveIntensity = value >= 45 ? 1.4 : 0.15;
    } else if (name === 'dutyCyclePct' && typeof value === 'number') {
      this.dutyCycle = Math.max(0.05, Math.min(1, value / 100));
    } else if (name === 'currentMa' && typeof value === 'number') {
      this.currentMa = Math.max(0, value);
      if (this.currentMa <= 0.1) this.updateElectronPositions();
    } else if (name === 'ledState' && typeof value === 'string') {
      const [bStr, effStr] = value.split(':');
      this.led?.setState(Number(bStr) || 0, (effStr as FaultVisualEffect) || 'none');
    }
    this.ctx?.requestRender();
  }

  private updateElectronPositions(): void {
    if (!this.electronMesh || this.wires.length === 0) return;
    const dummy = new THREE.Object3D();
    const flowing = this.currentMa > 0.15;
    for (let i = 0; i < this.maxElectrons; i++) {
      if (!flowing) {
        dummy.position.set(0, -20, 0);
        dummy.scale.set(0.001, 0.001, 0.001);
      } else {
        const wIdx = i % this.wires.length;
        const perWire = Math.ceil(this.maxElectrons / this.wires.length);
        const slot = Math.floor(i / this.wires.length);
        const t = (slot / perWire + this.electronPhase) % 1;
        dummy.position.copy(this.wires[wIdx].curve.getPointAt(t));
        dummy.scale.set(1, 1, 1);
      }
      dummy.updateMatrix();
      this.electronMesh.setMatrixAt(i, dummy.matrix);
    }
    this.electronMesh.instanceMatrix.needsUpdate = true;
  }

  public update(dt: number): boolean {
    if (!this.ctx) return false;
    let animating = this.led ? this.led.updateSmoke(dt) : false;

    if (this.variant === 'pwm-timer' && !this.ctx.reducedMotion && this.currentMa > 0.15) {
      this.pwmClock = (this.pwmClock + dt * 3.5) % 1;
      const pulseOn = this.pwmClock < this.dutyCycle;
      this.led?.setState(pulseOn ? 1.25 : 0.08, 'none');
      animating = true;
    }

    if (this.ctx.reducedMotion) return animating;

    if (this.currentMa > 0.15) {
      const speed = Math.min(1.5, 0.16 + (this.currentMa / 25) * 0.55);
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
    this.wires.forEach((w) => w.dispose());
    this.ownedMaterials.forEach((m) => m.dispose());
    this.electronMesh?.dispose();
    this.wires = [];
    this.ownedMaterials = [];
    this.swA = null;
    this.swB = null;
    this.resistor = null;
    this.led = null;
    this.potKnob = null;
    this.capMeter = null;
    this.bjtRingMat = null;
    this.electronMesh = null;
    this.root = null;
    this.ctx = null;
  }
}
