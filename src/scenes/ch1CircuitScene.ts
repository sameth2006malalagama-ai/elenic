// Interactive Chapter 1 Circuit Scene Module (Lessons 1–3: Voltage, Current Loop, Ohm's Law & Overload)
// Obeys Rule 2 (init/setParam/update/dispose, zero DOM access) & Rule 4 (instanced electrons, render-on-demand, full disposal).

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

export interface Ch1SceneConfig {
  id: string;
  includeSwitch: boolean;
  includeResistor: boolean;
  ledColorHex: number;
}

export class Ch1CircuitScene implements LessonSceneModule {
  public readonly id: string;
  private readonly cfg: Ch1SceneConfig;

  private ctx: SceneContext | null = null;
  private root: THREE.Group | null = null;
  private sw: SwitchVisual | null = null;
  private resistor: ResistorVisual | null = null;
  private led: LedVisual | null = null;
  private partObjects = new Map<string, THREE.Object3D>();
  private footprintPads = new Map<string, THREE.Group>();
  private ownedMaterials: THREE.Material[] = [];
  private hintRing: THREE.Mesh | null = null;
  private hintRingMat: THREE.MeshBasicMaterial | null = null;
  private snapPopTimers = new Map<string, number>();
  private hintPulse = 0;
  private wires: WireVisual[] = [];
  private wiresGroup: THREE.Group | null = null;
  private electronMesh: THREE.InstancedMesh | null = null;
  private readonly maxElectrons = 30;
  private electronPhase = 0;
  private currentMa = 0;

  constructor(cfg: Ch1SceneConfig) {
    this.id = cfg.id;
    this.cfg = cfg;
  }

  public init(ctx: SceneContext): void {
    this.ctx = ctx;
    this.root = new THREE.Group();
    this.root.name = `scene-${this.id}`;
    this.root.add(createWorkbenchBase());

    const partScale = 1.28;

    const battery = createBatteryMesh();
    battery.position.set(-3.1, 0.1, 0.15);
    battery.scale.setScalar(partScale);
    battery.userData.partId = 'bat1';
    this.partObjects.set('bat1', battery);
    this.root.add(battery);

    this.led = createLedMesh(this.cfg.ledColorHex);
    this.led.group.position.set(3.15, 0.1, 0.15);
    this.led.group.scale.setScalar(partScale);
    this.led.group.userData.partId = 'led1';
    this.partObjects.set('led1', this.led.group);
    this.root.add(this.led.group);

    // Wire anchor points aligned accurately to each component's bent metal lead tips
    const batPos = new THREE.Vector3(-3.1 + 1.04 * partScale, 0.28, 0.15 - 0.58 * partScale);
    const batNeg = new THREE.Vector3(-3.1 + 1.04 * partScale, 0.28, 0.15 + 0.58 * partScale);
    const ledAnode = new THREE.Vector3(3.15 - 0.3 * partScale, 0.28, 0.15);
    const ledCathode = new THREE.Vector3(3.15 + 0.28 * partScale, 0.28, 0.15);

    let lastOut = batPos;

    if (this.cfg.includeSwitch) {
      this.sw = createSwitchMesh();
      this.sw.group.position.set(this.cfg.includeResistor ? -1.05 : 0, 0.1, -1.65);
      this.sw.group.scale.setScalar(partScale);
      this.sw.group.userData.partId = 'sw1';
      this.partObjects.set('sw1', this.sw.group);
      this.root.add(this.sw.group);
      const swIn = new THREE.Vector3(this.sw.group.position.x - 1.14 * partScale, 0.28, -1.65);
      const swOut = new THREE.Vector3(this.sw.group.position.x + 1.14 * partScale, 0.28, -1.65);
      this.wires.push(createCurveWire(lastOut, swIn, 0xe05a47));
      lastOut = swOut;
    }

    if (this.cfg.includeResistor) {
      this.resistor = createResistorMesh(330);
      this.resistor.group.position.set(this.cfg.includeSwitch ? 1.5 : 0, 0.1, -1.35);
      this.resistor.group.scale.setScalar(partScale);
      this.resistor.group.userData.partId = 'r1';
      this.partObjects.set('r1', this.resistor.group);
      this.root.add(this.resistor.group);
      const rA = new THREE.Vector3(this.resistor.group.position.x - 1.4 * partScale, 0.28, -1.35);
      const rB = new THREE.Vector3(this.resistor.group.position.x + 1.4 * partScale, 0.28, -1.35);
      this.wires.push(createCurveWire(lastOut, rA, 0xe05a47));
      lastOut = rB;
    }

    this.wires.push(createCurveWire(lastOut, ledAnode, 0xd98a2b));
    this.wires.push(createCurveWire(ledCathode, batNeg, 0x3d70b2));
    this.wiresGroup = new THREE.Group();
    this.wires.forEach((w) => this.wiresGroup!.add(w.mesh));
    this.root.add(this.wiresGroup);

    // Build glowing 3D footprint pads (hidden until Take-Apart / Assemble mode activates)
    const padGeo = getSharedGeometry('assembly-fp-pad', () => new THREE.CylinderGeometry(1.15, 1.15, 0.08, 24));
    const ringGeo = getSharedGeometry('assembly-fp-ring', () => new THREE.TorusGeometry(1.15, 0.07, 10, 28));
    this.partObjects.forEach((obj, partId) => {
      const fpGroup = new THREE.Group();
      fpGroup.position.set(obj.position.x, 0.14, obj.position.z);
      fpGroup.userData = { footprintPartId: partId };
      const padMat = new THREE.MeshStandardMaterial({
        color: 0x2a9d8f,
        emissive: 0x2a9d8f,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.42
      });
      const rMat = new THREE.MeshBasicMaterial({ color: 0x2a9d8f });
      this.ownedMaterials.push(padMat, rMat);
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.userData = { footprintPartId: partId };
      const ring = new THREE.Mesh(ringGeo, rMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.04;
      fpGroup.add(pad, ring);
      fpGroup.visible = false;
      this.footprintPads.set(partId, fpGroup);
      this.root!.add(fpGroup);
    });

    // Pulsing Quiz Hint Beacon Ring
    this.hintRingMat = new THREE.MeshBasicMaterial({ color: 0xe05a47 });
    this.hintRing = new THREE.Mesh(
      getSharedGeometry('quiz-hint-ring', () => new THREE.TorusGeometry(1.38, 0.09, 12, 32)),
      this.hintRingMat
    );
    this.hintRing.rotation.x = Math.PI / 2;
    this.hintRing.position.y = 0.22;
    this.hintRing.visible = false;
    this.root.add(this.hintRing);

    // Instanced glowing charge spheres along the circuit wires (1 single draw call)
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
      this.sw?.setClosed(value);
    } else if (name === 'resistanceOhms' && typeof value === 'number') {
      this.resistor?.setOhms(value);
    } else if (name === 'resistorHot' && typeof value === 'boolean') {
      this.resistor?.setHot(value);
    } else if (name === 'resistorHeat' && typeof value === 'number') {
      this.resistor?.setHeatLevel(value);
    } else if (name === 'currentMa' && typeof value === 'number') {
      this.currentMa = Math.max(0, value);
      if (this.currentMa <= 0.1) {
        this.updateElectronPositions();
      }
    } else if (name === 'ledState' && typeof value === 'string') {
      const [brightStr, effectStr] = value.split(':');
      this.led?.setState(
        Number(brightStr) || 0,
        (effectStr as FaultVisualEffect) || 'none',
        this.ctx?.lowPowerMode ?? false
      );
    } else if (name === 'quizHintPartId' && typeof value === 'string') {
      if (this.hintRing) {
        const target = value ? this.partObjects.get(value) : undefined;
        if (target) {
          this.hintRing.position.set(target.position.x, 0.22, target.position.z);
          this.hintRing.visible = true;
        } else {
          this.hintRing.visible = false;
        }
      }
    } else if (name === 'assemblyPlacedIds' && typeof value === 'string') {
      // Empty string 'ALL' restores full normal live mode; comma-separated list shows only placed parts & footprints for unplaced ones
      if (value === 'ALL') {
        this.partObjects.forEach((obj) => {
          obj.visible = true;
          obj.scale.setScalar(1.28);
        });
        this.footprintPads.forEach((fp) => {
          fp.visible = false;
        });
        if (this.wiresGroup) this.wiresGroup.visible = true;
      } else {
        const placed = new Set(value ? value.split(',') : []);
        let allPlaced = true;
        this.partObjects.forEach((obj, partId) => {
          const wasVisible = obj.visible;
          const nowPlaced = placed.has(partId);
          obj.visible = nowPlaced;
          if (!wasVisible && nowPlaced) {
            this.snapPopTimers.set(partId, 0.35);
          }
          const fp = this.footprintPads.get(partId);
          if (fp) fp.visible = !nowPlaced;
          if (!nowPlaced) allPlaced = false;
        });
        if (this.wiresGroup) this.wiresGroup.visible = allPlaced;
      }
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

    // Satisfying snap pop-in animation when a part is dropped onto its footprint
    if (this.snapPopTimers.size > 0) {
      this.snapPopTimers.forEach((rem, partId) => {
        const obj = this.partObjects.get(partId);
        const nextRem = Math.max(0, rem - dt);
        if (obj) {
          if (nextRem <= 0 || this.ctx?.reducedMotion) {
            obj.scale.setScalar(1.28);
          } else {
            const p = 1 - nextRem / 0.35;
            const bounce = 1.28 * (1 + Math.sin(p * Math.PI) * 0.24);
            obj.scale.setScalar(bounce);
          }
        }
        if (nextRem <= 0) {
          this.snapPopTimers.delete(partId);
        } else {
          this.snapPopTimers.set(partId, nextRem);
          animating = true;
        }
      });
    }

    if (this.hintRing?.visible && !this.ctx.reducedMotion) {
      this.hintPulse += dt;
      const s = 1 + Math.sin(this.hintPulse * 5.5) * 0.12;
      this.hintRing.scale.set(s, s, 1);
      animating = true;
    }

    if (this.ctx.reducedMotion) {
      return animating;
    }

    if (this.currentMa > 0.15 && (!this.wiresGroup || this.wiresGroup.visible)) {
      const speed = Math.min(2.2, 0.08 + (this.currentMa / 20) * 0.65);
      this.electronPhase = (this.electronPhase + dt * speed) % 1;
      this.updateElectronPositions();
      return true;
    }

    return animating;
  }

  public dispose(): void {
    if (this.root && this.ctx) {
      this.ctx.scene.remove(this.root);
    }
    this.resistor?.dispose();
    this.led?.dispose();
    this.wires.forEach((w) => w.dispose());
    this.ownedMaterials.forEach((m) => m.dispose());
    this.hintRingMat?.dispose();
    this.electronMesh?.dispose();
    this.wires = [];
    this.ownedMaterials = [];
    this.partObjects.clear();
    this.footprintPads.clear();
    this.snapPopTimers.clear();
    this.sw = null;
    this.resistor = null;
    this.led = null;
    this.hintRing = null;
    this.hintRingMat = null;
    this.wiresGroup = null;
    this.electronMesh = null;
    this.root = null;
    this.ctx = null;
  }
}
