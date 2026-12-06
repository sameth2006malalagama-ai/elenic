// Interactive Build Mode & Free Build Sandbox 3D Scene Module
// Renders any CircuitNetlist dynamically with clickable 3D terminal pins, curved DuPont jumper wires,
// live simulation effects (LED glow, smoke, resistor heat, motor spin, fuse blow), and zero DOM access.

import * as THREE from 'three';
import type { LessonSceneModule, SceneContext } from './types.ts';
import { createWorkbenchBase, getSharedGeometry, getSharedMaterial } from './sharedAssets.ts';
import {
  createBatteryMesh,
  createBuzzerMesh,
  createCapacitorMesh,
  createCurveWire,
  createDcMotorMesh,
  createFuseMesh,
  createLdrMesh,
  createLedMesh,
  createPotentiometerMesh,
  createResistorMesh,
  createSwitchMesh,
  type CapacitorVisual,
  type FuseVisual,
  type LedVisual,
  type ResistorVisual,
  type SwitchVisual,
  type WireVisual
} from './partsFactory.ts';
import type { CircuitComponent, CircuitNetlist, StepResult } from '../sim/types.ts';

function createPinSocket(pinRef: string, polarity: 'pos' | 'neg' | 'neutral', localPos: THREE.Vector3): THREE.Mesh {
  const geo = getSharedGeometry('build-pin-socket', () => new THREE.CylinderGeometry(0.22, 0.22, 0.28, 16));
  const color = polarity === 'pos' ? 0xe05a47 : polarity === 'neg' ? 0x3d70b2 : 0xd98a2b;
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.45, emissive: 0x000000 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(localPos);
  mesh.castShadow = true;
  mesh.userData = { pinRef };
  return mesh;
}

export class BuildWorkbenchScene implements LessonSceneModule {
  public readonly id = 'build-workbench';

  private ctx: SceneContext | null = null;
  private root: THREE.Group | null = null;
  private partsRoot: THREE.Group | null = null;
  private wiresRoot: THREE.Group | null = null;

  private pinMeshes = new Map<string, THREE.Mesh>();
  private ledVisuals = new Map<string, LedVisual>();
  private resVisuals = new Map<string, ResistorVisual>();
  private swVisuals = new Map<string, SwitchVisual>();
  private capVisuals = new Map<string, CapacitorVisual>();
  private fuseVisuals = new Map<string, FuseVisual>();
  private motorRotors = new Map<string, { group: THREE.Group; rotor: THREE.Group; rpm: number }>();
  private wireVisuals: WireVisual[] = [];
  private ownedMaterials: THREE.Material[] = [];
  private electronMesh: THREE.InstancedMesh | null = null;
  private readonly maxElectrons = 32;
  private electronPhase = 0;
  private currentMa = 0;

  private selectedPinRef: string | null = null;

  public init(ctx: SceneContext): void {
    this.ctx = ctx;
    this.root = new THREE.Group();
    this.root.name = 'scene-build-workbench';
    this.root.add(createWorkbenchBase());

    this.partsRoot = new THREE.Group();
    this.wiresRoot = new THREE.Group();
    this.root.add(this.partsRoot, this.wiresRoot);

    // Instanced current particles flowing along user-placed jumper wires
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
    if (name === 'netlistJson' && typeof value === 'string') {
      try {
        const netlist = JSON.parse(value) as CircuitNetlist;
        this.rebuildNetlist(netlist);
      } catch {
        // ignore invalid json
      }
    } else if (name === 'selectedPin' && typeof value === 'string') {
      this.selectedPinRef = value || null;
      this.syncPinHighlights();
    } else if (name === 'simResultJson' && typeof value === 'string') {
      try {
        const sim = JSON.parse(value) as StepResult;
        this.applySimulationOutputs(sim);
      } catch {
        // ignore invalid json
      }
    }
    this.ctx?.requestRender();
  }

  private clearDynamicMeshes(): void {
    this.partsRoot?.clear();
    this.wiresRoot?.clear();
    this.ledVisuals.forEach((v) => v.dispose());
    this.resVisuals.forEach((v) => v.dispose());
    this.capVisuals.forEach((v) => v.dispose());
    this.fuseVisuals.forEach((v) => v.dispose());
    this.wireVisuals.forEach((w) => w.dispose());
    this.ownedMaterials.forEach((m) => m.dispose());
    this.pinMeshes.clear();
    this.ledVisuals.clear();
    this.resVisuals.clear();
    this.swVisuals.clear();
    this.capVisuals.clear();
    this.fuseVisuals.clear();
    this.motorRotors.clear();
    this.wireVisuals = [];
    this.ownedMaterials = [];
    this.currentMa = 0;
    this.updateElectronPositions();
  }

  private rebuildNetlist(netlist: CircuitNetlist): void {
    if (!this.partsRoot || !this.wiresRoot) return;
    this.clearDynamicMeshes();

    const comps = netlist.components;
    const cols = Math.max(1, Math.min(4, Math.ceil(comps.length / 2)));

    comps.forEach((comp, idx) => {
      const row = Math.floor(idx / cols);
      const col = idx % cols;
      const x = (col - (cols - 1) / 2) * 3.1;
      const z = comps.length <= cols ? 0 : row === 0 ? -1.55 : 1.55;
      this.mountComponent(comp, x, z);
    });

    this.partsRoot.updateMatrixWorld(true);

    const wirePalette = [0xe05a47, 0xd98a2b, 0x2a9d8f, 0x3d70b2, 0x7b52ab];
    netlist.wires.forEach((wire, idx) => {
      const pA = this.pinMeshes.get(wire.from);
      const pB = this.pinMeshes.get(wire.to);
      if (!pA || !pB) return;
      const vA = new THREE.Vector3();
      const vB = new THREE.Vector3();
      pA.getWorldPosition(vA);
      pB.getWorldPosition(vB);
      const wv = createCurveWire(vA, vB, wirePalette[idx % wirePalette.length]);
      wv.mesh.userData = { wireId: wire.id };
      this.wireVisuals.push(wv);
      this.wiresRoot!.add(wv.mesh);
    });

    this.syncPinHighlights();
  }

  private mountComponent(comp: CircuitComponent, x: number, z: number): void {
    if (!this.partsRoot) return;
    const holder = new THREE.Group();
    holder.position.set(x, 0.1, z);
    holder.scale.setScalar(1.12);
    holder.userData.partId = comp.id;

    if (comp.type === 'battery') {
      holder.add(createBatteryMesh());
      this.addPin(holder, `${comp.id}:pos`, 'pos', new THREE.Vector3(1.15, 0.22, -0.65));
      this.addPin(holder, `${comp.id}:neg`, 'neg', new THREE.Vector3(1.15, 0.22, 0.65));
    } else if (comp.type === 'resistor') {
      const rv = createResistorMesh(comp.params.resistanceOhms ?? 330);
      this.resVisuals.set(comp.id, rv);
      holder.add(rv.group);
      this.addPin(holder, `${comp.id}:a`, 'neutral', new THREE.Vector3(-1.4, 0.22, 0));
      this.addPin(holder, `${comp.id}:b`, 'neutral', new THREE.Vector3(1.4, 0.22, 0));
    } else if (comp.type === 'led') {
      const lv = createLedMesh(0xe05a47);
      this.ledVisuals.set(comp.id, lv);
      holder.add(lv.group);
      this.addPin(holder, `${comp.id}:anode`, 'pos', new THREE.Vector3(-0.75, 0.22, 0));
      this.addPin(holder, `${comp.id}:cathode`, 'neg', new THREE.Vector3(0.75, 0.22, 0));
    } else if (comp.type === 'switch') {
      const sv = createSwitchMesh();
      sv.setClosed(comp.params.closed !== false);
      this.swVisuals.set(comp.id, sv);
      holder.add(sv.group);
      this.addPin(holder, `${comp.id}:in`, 'neutral', new THREE.Vector3(-1.2, 0.22, 0));
      this.addPin(holder, `${comp.id}:out`, 'neutral', new THREE.Vector3(1.2, 0.22, 0));
    } else if (comp.type === 'motor') {
      const mv = createDcMotorMesh();
      holder.add(mv.group);
      this.motorRotors.set(comp.id, { group: mv.group, rotor: mv.rotor, rpm: 0 });
      this.addPin(holder, `${comp.id}:pos`, 'pos', new THREE.Vector3(-1.15, 0.22, 0));
      this.addPin(holder, `${comp.id}:neg`, 'neg', new THREE.Vector3(1.15, 0.22, 0));
    } else if (comp.type === 'fuse') {
      const fv = createFuseMesh();
      this.fuseVisuals.set(comp.id, fv);
      holder.add(fv.group);
      this.addPin(holder, `${comp.id}:a`, 'neutral', new THREE.Vector3(-1.25, 0.22, 0));
      this.addPin(holder, `${comp.id}:b`, 'neutral', new THREE.Vector3(1.25, 0.22, 0));
    } else if (comp.type === 'capacitor') {
      const cv = createCapacitorMesh(true);
      this.capVisuals.set(comp.id, cv);
      holder.add(cv.group);
      this.addPin(holder, `${comp.id}:pos`, 'pos', new THREE.Vector3(-0.75, 0.22, 0));
      this.addPin(holder, `${comp.id}:neg`, 'neg', new THREE.Vector3(0.75, 0.22, 0));
    } else if (comp.type === 'buzzer') {
      holder.add(createBuzzerMesh());
      this.addPin(holder, `${comp.id}:pos`, 'pos', new THREE.Vector3(-0.95, 0.22, 0));
      this.addPin(holder, `${comp.id}:neg`, 'neg', new THREE.Vector3(0.95, 0.22, 0));
    } else if (comp.type === 'ldr') {
      holder.add(createLdrMesh());
      this.addPin(holder, `${comp.id}:a`, 'neutral', new THREE.Vector3(-0.85, 0.22, 0));
      this.addPin(holder, `${comp.id}:b`, 'neutral', new THREE.Vector3(0.85, 0.22, 0));
    } else if (comp.type === 'potentiometer') {
      const pv = createPotentiometerMesh();
      holder.add(pv.group);
      const p0 = comp.pins[0] ?? 'a';
      const p1 = comp.pins[1] ?? 'b';
      this.addPin(holder, `${comp.id}:${p0}`, 'neutral', new THREE.Vector3(-1.05, 0.22, 0.45));
      this.addPin(holder, `${comp.id}:${p1}`, 'neutral', new THREE.Vector3(1.05, 0.22, 0.45));
    } else {
      const cyl = new THREE.Mesh(
        getSharedGeometry('b-gen-cyl', () => new THREE.CylinderGeometry(0.72, 0.72, 1.1, 20)),
        getSharedMaterial('b-gen-mat', () => new THREE.MeshStandardMaterial({ color: 0x264653, roughness: 0.45 }))
      );
      cyl.position.y = 0.68;
      cyl.castShadow = true;
      holder.add(cyl);
      const p0 = comp.pins[0] ?? 'a';
      const p1 = comp.pins[1] ?? 'b';
      this.addPin(holder, `${comp.id}:${p0}`, p0 === 'pos' ? 'pos' : 'neutral', new THREE.Vector3(-1.05, 0.22, 0));
      this.addPin(holder, `${comp.id}:${p1}`, p1 === 'neg' ? 'neg' : 'neutral', new THREE.Vector3(1.05, 0.22, 0));
    }

    this.partsRoot.add(holder);
  }

  private addPin(holder: THREE.Group, pinRef: string, polarity: 'pos' | 'neg' | 'neutral', pos: THREE.Vector3): void {
    const socket = createPinSocket(pinRef, polarity, pos);
    this.ownedMaterials.push(socket.material as THREE.Material);
    this.pinMeshes.set(pinRef, socket);
    holder.add(socket);
  }

  private syncPinHighlights(): void {
    this.pinMeshes.forEach((mesh, pinRef) => {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (pinRef === this.selectedPinRef) {
        mat.emissive.setHex(0xffbe0b);
        mat.emissiveIntensity = 1.2;
        mesh.scale.set(1.38, 1.38, 1.38);
      } else {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
        mesh.scale.set(1, 1, 1);
      }
    });
  }

  private applySimulationOutputs(sim: StepResult): void {
    this.currentMa = sim.valid ? Math.max(0, sim.totalCurrentMa) : 0;
    const lowPower = this.ctx?.lowPowerMode ?? false;
    Object.values(sim.components).forEach((out) => {
      const lv = this.ledVisuals.get(out.id);
      if (lv) lv.setState(out.intensity, out.visualEffect, lowPower);
      const rv = this.resVisuals.get(out.id);
      if (rv) {
        const heat = out.visualEffect === 'heat_glow' ? 1 : Math.min(0.85, out.powerMw / 260);
        rv.setHeatLevel(heat);
      }
      const fv = this.fuseVisuals.get(out.id);
      if (fv) fv.setBlown(out.visualEffect === 'fuse_blow');
      const cv = this.capVisuals.get(out.id);
      if (cv) cv.setChargeRatio(out.intensity);
      const mr = this.motorRotors.get(out.id);
      if (mr) {
        // Spin proportional to voltage across motor (or sim motorRpm)
        const rpmFromVoltage = Math.abs(out.voltageDropV) * 320;
        mr.rpm = out.motorRpm !== undefined && Math.abs(out.motorRpm) > 0 ? out.motorRpm : rpmFromVoltage;
        mr.group.userData.callout = {
          title: 'Brushed DC Motor',
          detail:
            Math.abs(mr.rpm) > 10
              ? `${Math.round(Math.abs(mr.rpm))} RPM (${Math.abs(out.voltageDropV).toFixed(1)} V)`
              : 'Stopped (0 V)'
        };
      }
    });
    this.updateElectronPositions();
  }

  private updateElectronPositions(): void {
    if (!this.electronMesh) return;
    const dummy = new THREE.Object3D();
    const flowing = this.currentMa > 0.15 && this.wireVisuals.length > 0;
    const activeCount = this.ctx?.lowPowerMode ? Math.floor(this.maxElectrons / 2) : this.maxElectrons;
    const particleScale = Math.min(1.3, 0.82 + this.currentMa / 45);
    for (let i = 0; i < this.maxElectrons; i++) {
      if (!flowing || i >= activeCount) {
        dummy.position.set(0, -20, 0);
        dummy.scale.set(0.001, 0.001, 0.001);
      } else {
        const wIdx = i % this.wireVisuals.length;
        const perWire = Math.ceil(activeCount / this.wireVisuals.length);
        const slot = Math.floor(i / this.wireVisuals.length);
        const t = (slot / perWire + this.electronPhase) % 1;
        dummy.position.copy(this.wireVisuals[wIdx].curve.getPointAt(t));
        dummy.scale.setScalar(particleScale);
      }
      dummy.updateMatrix();
      this.electronMesh.setMatrixAt(i, dummy.matrix);
    }
    this.electronMesh.instanceMatrix.needsUpdate = true;
  }

  public update(dt: number): boolean {
    if (!this.ctx) return false;
    let animating = false;
    this.ledVisuals.forEach((lv) => {
      if (lv.updateSmoke(dt, this.ctx!.reducedMotion)) animating = true;
    });
    this.fuseVisuals.forEach((fv) => {
      if (fv.updateBlowSmoke(dt, this.ctx!.reducedMotion)) animating = true;
    });
    if (!this.ctx.reducedMotion) {
      this.motorRotors.forEach((mr) => {
        if (Math.abs(mr.rpm) > 10) {
          mr.rotor.rotation.y += (mr.rpm / 60) * Math.PI * 0.4 * dt;
          animating = true;
        }
      });
      if (this.currentMa > 0.15 && this.wireVisuals.length > 0) {
        const speed = Math.min(2.2, 0.08 + (this.currentMa / 20) * 0.65);
        this.electronPhase = (this.electronPhase + dt * speed) % 1;
        this.updateElectronPositions();
        animating = true;
      }
    }
    return animating;
  }

  public dispose(): void {
    this.clearDynamicMeshes();
    this.electronMesh?.dispose();
    this.electronMesh = null;
    if (this.root && this.ctx) {
      this.ctx.scene.remove(this.root);
    }
    this.root = null;
    this.partsRoot = null;
    this.wiresRoot = null;
    this.ctx = null;
  }
}
