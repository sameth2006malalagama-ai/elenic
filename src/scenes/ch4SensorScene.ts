// Procedural 3D Scenes for Chapter 4: Sensors & Actuators (Lessons 10–17)
// Strictly obeys Rule 2 (DOM-free init/setParam/update/dispose) & Rule 4 (shared assets, instanced particles, disposal).

import * as THREE from 'three';
import type { LessonSceneModule, SceneContext } from './types.ts';
import {
  createContactShadow,
  createRoundedBoxGeometry,
  createWorkbenchBase,
  getCanvasLabelTexture,
  getSharedGeometry,
  getSharedMaterial
} from './sharedAssets.ts';
import {
  createBatteryMesh,
  createBuzzerMesh,
  createCurveWire,
  createDcMotorMesh,
  createFuseMesh,
  createLdrMesh,
  createLedMesh,
  createResistorMesh,
  createSwitchMesh,
  createTransistorMesh,
  type DcMotorVisual,
  type FuseVisual,
  type LedVisual,
  type ResistorVisual,
  type SwitchVisual,
  type TransistorVisual,
  type WireVisual
} from './partsFactory.ts';
import type { FaultVisualEffect } from '../sim/types.ts';

export type Ch4Variant =
  | 'ldr-light'
  | 'dc-motor'
  | 'motor-reverse'
  | 'piezo-buzzer'
  | 'fuse-protection'
  | 'night-light'
  | 'distance-alert'
  | 'sensor-capstone';

export class Ch4SensorScene implements LessonSceneModule {
  public readonly id: string;
  private readonly variant: Ch4Variant;

  private ctx: SceneContext | null = null;
  private root: THREE.Group | null = null;
  private sw: SwitchVisual | null = null;
  private resistor: ResistorVisual | null = null;
  private led: LedVisual | null = null;
  private motor: DcMotorVisual | null = null;
  private fuse: FuseVisual | null = null;
  private bjt: TransistorVisual | null = null;
  private sunOrb: THREE.Mesh | null = null;
  private sunMat: THREE.MeshStandardMaterial | null = null;
  private soundRings: THREE.Mesh[] = [];
  private soundRingMat: THREE.MeshBasicMaterial | null = null;
  private obstacleMesh: THREE.Group | null = null;
  private servoArmPivot: THREE.Group | null = null;
  private polarityMat: THREE.MeshStandardMaterial | null = null;
  private wires: WireVisual[] = [];
  private electronMesh: THREE.InstancedMesh | null = null;
  private readonly maxElectrons = 28;
  private electronPhase = 0;
  private currentMa = 0;
  private motorRpm = 0;
  private reverseDir = false;
  private buzzerActive = false;
  private soundClock = 0;

  constructor(id: string, variant: Ch4Variant) {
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
    battery.position.set(-3.3, 0.1, 0.15);
    battery.scale.setScalar(partScale);
    battery.userData.partId = 'bat1';
    this.root.add(battery);

    const batPos = new THREE.Vector3(-3.3 + 1.04 * partScale, 0.28, 0.15 - 0.58 * partScale);
    const batNeg = new THREE.Vector3(-3.3 + 1.04 * partScale, 0.28, 0.15 + 0.58 * partScale);

    if (this.variant === 'ldr-light') {
      const ldr = createLdrMesh();
      ldr.position.set(0, 0.1, -0.8);
      ldr.scale.setScalar(1.38);
      ldr.userData.partId = 'r1';
      this.root.add(ldr);

      // Overhead ambient sun-lamp orb
      this.sunMat = new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0xffbe0b,
        emissiveIntensity: 0.4,
        roughness: 0.2
      });
      this.sunOrb = new THREE.Mesh(
        getSharedGeometry('ch4-sun-orb', () => new THREE.SphereGeometry(0.55, 20, 20)),
        this.sunMat
      );
      this.sunOrb.position.set(0, 3.05, -0.8);
      this.root.add(this.sunOrb);

      this.led = createLedMesh(0x2a9d8f);
      this.led.group.position.set(3.15, 0.1, 0.15);
      this.led.group.scale.setScalar(partScale);
      this.led.group.userData.partId = 'led1';
      this.root.add(this.led.group);

      this.wires.push(
        createCurveWire(batPos, new THREE.Vector3(-0.35, 0.28, -0.8), 0xe05a47),
        createCurveWire(new THREE.Vector3(0.35, 0.28, -0.8), new THREE.Vector3(2.8, 0.28, 0.15), 0xd98a2b),
        createCurveWire(new THREE.Vector3(3.5, 0.28, 0.15), batNeg, 0x3d70b2)
      );
    } else if (this.variant === 'dc-motor') {
      this.sw = createSwitchMesh();
      this.sw.group.position.set(-0.3, 0.1, -1.65);
      this.sw.group.scale.setScalar(1.18);
      this.sw.group.userData.partId = 'sw1';
      this.root.add(this.sw.group);

      this.motor = createDcMotorMesh();
      this.motor.group.position.set(2.8, 0.1, 0.2);
      this.motor.group.scale.setScalar(1.32);
      this.motor.group.userData.partId = 'm1';
      this.root.add(this.motor.group);

      this.wires.push(
        createCurveWire(batPos, new THREE.Vector3(-1.6, 0.28, -1.65), 0xe05a47),
        createCurveWire(new THREE.Vector3(1.0, 0.28, -1.65), new THREE.Vector3(1.4, 0.28, 0.2), 0xd98a2b),
        createCurveWire(new THREE.Vector3(4.1, 0.28, 0.2), batNeg, 0x3d70b2)
      );
    } else if (this.variant === 'motor-reverse') {
      // Polarity reverser indicator block in the middle
      const revBlock = new THREE.Group();
      revBlock.position.set(-0.15, 0.1, -0.2);
      revBlock.add(createContactShadow(1.0, 0.7));
      this.polarityMat = new THREE.MeshStandardMaterial({
        color: 0x2a9d8f,
        emissive: 0x2a9d8f,
        emissiveIntensity: 0.35,
        roughness: 0.38
      });
      const revBox = new THREE.Mesh(
        getSharedGeometry('ch4-rev-box', () => createRoundedBoxGeometry(1.5, 0.52, 1.0, 0.08, 2)),
        this.polarityMat
      );
      revBox.position.y = 0.32;
      revBox.castShadow = true;
      revBlock.userData.callout = { title: 'Polarity Reverser', detail: 'Swaps + and − leads to reverse spin' };
      revBlock.add(revBox);
      this.root.add(revBlock);

      this.motor = createDcMotorMesh();
      this.motor.group.position.set(2.9, 0.1, 0.15);
      this.motor.group.scale.setScalar(1.34);
      this.motor.group.userData.partId = 'm1';
      this.root.add(this.motor.group);

      this.wires.push(
        createCurveWire(batPos, new THREE.Vector3(-0.9, 0.32, -0.5), 0xe05a47),
        createCurveWire(new THREE.Vector3(0.6, 0.32, -0.5), new THREE.Vector3(1.5, 0.28, 0.15), 0xe05a47),
        createCurveWire(new THREE.Vector3(4.2, 0.28, 0.15), new THREE.Vector3(0.6, 0.32, 0.1), 0x3d70b2),
        createCurveWire(new THREE.Vector3(-0.9, 0.32, 0.1), batNeg, 0x3d70b2)
      );
    } else if (this.variant === 'piezo-buzzer') {
      this.sw = createSwitchMesh();
      this.sw.group.position.set(-0.2, 0.1, -1.6);
      this.sw.group.scale.setScalar(1.18);
      this.sw.group.userData.partId = 'sw1';
      this.root.add(this.sw.group);

      const buzzer = createBuzzerMesh();
      buzzer.position.set(2.8, 0.1, 0.2);
      buzzer.scale.setScalar(1.38);
      buzzer.userData.partId = 'bz1';
      this.root.add(buzzer);

      this.addSoundRingsAt(2.8, 1.95, 0.2);

      this.wires.push(
        createCurveWire(batPos, new THREE.Vector3(-1.5, 0.28, -1.6), 0xe05a47),
        createCurveWire(new THREE.Vector3(1.1, 0.28, -1.6), new THREE.Vector3(2.3, 0.28, 0.2), 0xd98a2b),
        createCurveWire(new THREE.Vector3(3.3, 0.28, 0.2), batNeg, 0x3d70b2)
      );
    } else if (this.variant === 'fuse-protection') {
      this.fuse = createFuseMesh();
      this.fuse.group.position.set(-0.95, 0.1, -1.55);
      this.fuse.group.scale.setScalar(1.18);
      this.fuse.group.userData.partId = 'f1';
      this.root.add(this.fuse.group);

      this.resistor = createResistorMesh(220);
      this.resistor.group.position.set(1.55, 0.1, -1.45);
      this.resistor.group.scale.setScalar(1.12);
      this.resistor.group.userData.partId = 'r1';
      this.root.add(this.resistor.group);

      this.motor = createDcMotorMesh();
      this.motor.group.position.set(2.95, 0.1, 0.65);
      this.motor.group.scale.setScalar(1.18);
      this.motor.group.userData.partId = 'm1';
      this.root.add(this.motor.group);

      this.wires.push(
        createCurveWire(batPos, new THREE.Vector3(-2.35, 0.28, -1.55), 0xe05a47),
        createCurveWire(new THREE.Vector3(0.45, 0.28, -1.55), new THREE.Vector3(0.1, 0.28, -1.45), 0xd98a2b),
        createCurveWire(new THREE.Vector3(3.0, 0.28, -1.45), new THREE.Vector3(1.85, 0.28, 0.65), 0xd98a2b),
        createCurveWire(new THREE.Vector3(4.05, 0.28, 0.65), batNeg, 0x3d70b2)
      );
    } else if (this.variant === 'night-light') {
      const ldr = createLdrMesh();
      ldr.position.set(-0.95, 0.1, -1.3);
      ldr.scale.setScalar(1.22);
      ldr.userData.partId = 'r1';
      this.root.add(ldr);

      this.bjt = createTransistorMesh(true);
      this.bjt.group.position.set(1.0, 0.1, -0.9);
      this.bjt.group.scale.setScalar(1.22);
      this.bjt.group.userData.partId = 'q1';
      this.root.add(this.bjt.group);

      this.sunMat = new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0xffbe0b,
        emissiveIntensity: 0.85,
        roughness: 0.2
      });
      this.sunOrb = new THREE.Mesh(
        getSharedGeometry('ch4-sun-orb', () => new THREE.SphereGeometry(0.55, 20, 20)),
        this.sunMat
      );
      this.sunOrb.position.set(-0.95, 2.95, -1.3);
      this.root.add(this.sunOrb);

      this.led = createLedMesh(0xf4a261);
      this.led.group.position.set(3.2, 0.1, 0.15);
      this.led.group.scale.setScalar(partScale);
      this.led.group.userData.partId = 'led1';
      this.root.add(this.led.group);

      this.wires.push(
        createCurveWire(batPos, new THREE.Vector3(-1.25, 0.28, -1.3), 0xe05a47),
        createCurveWire(new THREE.Vector3(-0.65, 0.28, -1.3), new THREE.Vector3(0.6, 0.28, -0.9), 0x2a9d8f),
        createCurveWire(new THREE.Vector3(1.4, 0.28, -0.9), new THREE.Vector3(2.85, 0.28, 0.15), 0xd98a2b),
        createCurveWire(new THREE.Vector3(3.55, 0.28, 0.15), batNeg, 0x3d70b2)
      );
    } else if (this.variant === 'distance-alert') {
      // Procedural HC-SR04 Ultrasonic Sensor Module
      const sonar = new THREE.Group();
      sonar.position.set(-0.6, 0.1, -1.5);
      sonar.add(createContactShadow(1.3, 0.6));
      const pcb = new THREE.Mesh(
        getSharedGeometry('ch4-sonar-pcb', () => createRoundedBoxGeometry(2.2, 1.05, 0.18, 0.05, 2)),
        getSharedMaterial('ch4-sonar-blue', () => new THREE.MeshStandardMaterial({ color: 0x2a5ea8, roughness: 0.45 }))
      );
      pcb.position.y = 0.72;
      pcb.castShadow = true;
      const eyeGeo = getSharedGeometry('ch4-sonar-eye', () => new THREE.CylinderGeometry(0.36, 0.36, 0.46, 22));
      const eyeMat = getSharedMaterial('part-brushed-steel', () =>
        new THREE.MeshStandardMaterial({ color: 0xb7c0cc, roughness: 0.26, metalness: 0.85 })
      );
      const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
      eyeL.rotation.x = Math.PI / 2;
      eyeL.position.set(-0.55, 0.72, 0.28);
      const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
      eyeR.rotation.x = Math.PI / 2;
      eyeR.position.set(0.55, 0.72, 0.28);
      sonar.userData.callout = { title: 'Ultrasonic Sonar (HC-SR04)', detail: 'Measures obstacle distance with sound echoes' };
      sonar.add(pcb, eyeL, eyeR);
      this.root.add(sonar);

      // Movable obstacle block sliding in front of the sonar
      this.obstacleMesh = new THREE.Group();
      this.obstacleMesh.position.set(-0.6, 0.1, 1.5);
      this.obstacleMesh.add(createContactShadow(0.75, 0.45));
      const obsMat = getSharedMaterial('ch4-obs-mat', () => {
        const tex = getCanvasLabelTexture('ch4-obstacle-stripe', 128, 128, (c, w, h) => {
          c.fillStyle = '#f4a261';
          c.fillRect(0, 0, w, h);
          c.fillStyle = '#241e18';
          for (let i = -h; i < w + h; i += 32) {
            c.beginPath();
            c.moveTo(i, 0);
            c.lineTo(i + 14, 0);
            c.lineTo(i - 26, h);
            c.lineTo(i - 40, h);
            c.closePath();
            c.fill();
          }
        });
        return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.48 });
      });
      const obsBox = new THREE.Mesh(
        getSharedGeometry('ch4-obs-box', () => createRoundedBoxGeometry(1.3, 1.25, 0.55, 0.07, 2)),
        obsMat
      );
      obsBox.position.y = 0.65;
      obsBox.castShadow = true;
      this.obstacleMesh.userData.callout = { title: 'Target Obstacle', detail: 'Move ≤ 25 cm to trigger alert' };
      this.obstacleMesh.add(obsBox);
      this.root.add(this.obstacleMesh);

      this.led = createLedMesh(0xe05a47);
      this.led.group.position.set(2.35, 0.1, -1.1);
      this.led.group.scale.setScalar(1.15);
      this.led.group.userData.partId = 'led1';
      this.root.add(this.led.group);

      const buzzer = createBuzzerMesh();
      buzzer.position.set(3.15, 0.1, 0.85);
      buzzer.scale.setScalar(1.15);
      buzzer.userData.partId = 'bz1';
      this.root.add(buzzer);
      this.addSoundRingsAt(3.15, 1.65, 0.85);

      this.wires.push(
        createCurveWire(batPos, new THREE.Vector3(-1.5, 0.28, -1.5), 0xe05a47),
        createCurveWire(new THREE.Vector3(0.4, 0.28, -1.5), new THREE.Vector3(2.05, 0.28, -1.1), 0xd98a2b),
        createCurveWire(new THREE.Vector3(2.65, 0.28, -1.1), new THREE.Vector3(3.15, 0.28, 0.85), 0x2a9d8f),
        createCurveWire(new THREE.Vector3(3.15, 0.28, 0.85), batNeg, 0x3d70b2)
      );
    } else {
      // Lesson 17 Capstone: Smart Servo Barrier Gate
      this.sw = createSwitchMesh();
      this.sw.group.position.set(-1.1, 0.1, -1.65);
      this.sw.group.scale.setScalar(1.08);
      this.sw.group.userData.partId = 'sw1';
      this.root.add(this.sw.group);

      // Procedural SG90-style Micro Servo + Rotating Barrier Gate Arm
      const servoGroup = new THREE.Group();
      servoGroup.position.set(0.9, 0.1, -0.3);
      servoGroup.add(createContactShadow(1.15, 0.85));
      const servoBody = new THREE.Mesh(
        getSharedGeometry('ch4-servo-body', () => createRoundedBoxGeometry(1.45, 1.25, 0.88, 0.08, 2)),
        getSharedMaterial('ch4-servo-blue', () => new THREE.MeshStandardMaterial({ color: 0x1d70b8, roughness: 0.36 }))
      );
      servoBody.position.y = 0.66;
      servoBody.castShadow = true;

      const gearBoss = new THREE.Mesh(
        getSharedGeometry('ch4-servo-boss', () => new THREE.CylinderGeometry(0.32, 0.34, 0.24, 20)),
        getSharedMaterial('part-white-gloss', () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22 }))
      );
      gearBoss.position.set(0.28, 1.38, 0);

      this.servoArmPivot = new THREE.Group();
      this.servoArmPivot.position.set(0.28, 1.52, 0);
      const arm = new THREE.Mesh(
        getSharedGeometry('ch4-servo-arm', () => createRoundedBoxGeometry(2.15, 0.14, 0.28, 0.04, 2)),
        getSharedMaterial('ch4-servo-arm-mat', () => new THREE.MeshStandardMaterial({ color: 0xe05a47, roughness: 0.28 }))
      );
      arm.position.x = 0.92;
      arm.castShadow = true;
      this.servoArmPivot.add(arm);

      servoGroup.userData.callout = { title: 'Micro Servo Gate', detail: 'Rotates barrier arm from 0° to 180°' };
      servoGroup.add(servoBody, gearBoss, this.servoArmPivot);
      this.root.add(servoGroup);

      this.led = createLedMesh(0x2a9d8f);
      this.led.group.position.set(3.35, 0.1, 0.3);
      this.led.group.scale.setScalar(1.18);
      this.led.group.userData.partId = 'led1';
      this.root.add(this.led.group);

      this.wires.push(
        createCurveWire(batPos, new THREE.Vector3(-2.3, 0.28, -1.65), 0xe05a47),
        createCurveWire(new THREE.Vector3(0.1, 0.28, -1.65), new THREE.Vector3(0.4, 0.28, -0.3), 0xd98a2b),
        createCurveWire(new THREE.Vector3(1.5, 0.28, -0.3), new THREE.Vector3(3.0, 0.28, 0.3), 0x2a9d8f),
        createCurveWire(new THREE.Vector3(3.7, 0.28, 0.3), batNeg, 0x3d70b2)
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

  private addSoundRingsAt(x: number, y: number, z: number): void {
    this.soundRingMat = new THREE.MeshBasicMaterial({
      color: 0x3d70b2,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide
    });
    const ringGeo = getSharedGeometry('ch4-sound-ring', () => new THREE.TorusGeometry(0.65, 0.045, 8, 28));
    this.soundRings = [0, 1, 2].map(() => {
      const m = new THREE.Mesh(ringGeo, this.soundRingMat!);
      m.rotation.x = Math.PI / 2;
      m.position.set(x, y, z);
      m.visible = false;
      this.root!.add(m);
      return m;
    });
  }

  public setParam(name: string, value: number | boolean | string): void {
    const lowPower = this.ctx?.lowPowerMode ?? false;
    if (name === 'switchClosed' && typeof value === 'boolean') {
      this.sw?.setClosed(value);
    } else if (name === 'resistanceOhms' && typeof value === 'number') {
      this.resistor?.setOhms(value);
    } else if (name === 'resistorHeat' && typeof value === 'number') {
      this.resistor?.setHeatLevel(value);
    } else if (name === 'lightPct' && typeof value === 'number') {
      if (this.sunMat && this.sunOrb) {
        const l = Math.max(0, Math.min(1, value / 100));
        this.sunMat.color.setHex(l < 0.3 ? 0x456085 : 0xffd166);
        this.sunMat.emissive.setHex(l < 0.3 ? 0x1e3557 : 0xffbe0b);
        this.sunMat.emissiveIntensity = 0.15 + l * 1.4;
        const s = 0.72 + l * 0.45;
        this.sunOrb.scale.setScalar(s);
      }
      if (this.variant === 'night-light') {
        this.bjt?.setActive(value <= 35);
      }
    } else if (name === 'reversePolarity' && typeof value === 'boolean') {
      this.reverseDir = value;
      if (this.polarityMat) {
        this.polarityMat.color.setHex(value ? 0xe05a47 : 0x2a9d8f);
        this.polarityMat.emissive.setHex(value ? 0xe05a47 : 0x2a9d8f);
      }
    } else if (name === 'motorRpm' && typeof value === 'number') {
      this.motorRpm = value;
      if (this.motor) {
        const dirLabel = this.reverseDir ? 'CCW (Reverse)' : 'CW (Forward)';
        this.motor.group.userData.callout = {
          title: 'Brushed DC Motor',
          detail: Math.abs(value) > 10 ? `${Math.round(Math.abs(value))} RPM • ${dirLabel}` : 'Stopped (0 RPM)'
        };
      }
    } else if (name === 'fuseBlown' && typeof value === 'boolean') {
      this.fuse?.setBlown(value);
    } else if (name === 'distanceCm' && typeof value === 'number') {
      if (this.obstacleMesh) {
        const norm = Math.max(0, Math.min(1, (value - 10) / 90));
        this.obstacleMesh.position.z = -0.35 + norm * 2.45;
        this.obstacleMesh.userData.callout = {
          title: 'Target Obstacle',
          detail: value <= 25 ? `${value} cm — ALERT TRIGGERED!` : `${value} cm — safe distance`
        };
      }
      this.buzzerActive = value <= 30;
      this.syncSoundRingsStatic();
    } else if (name === 'servoAngle' && typeof value === 'number') {
      if (this.servoArmPivot) {
        this.servoArmPivot.rotation.y = (value * Math.PI) / 180;
      }
    } else if (name === 'currentMa' && typeof value === 'number') {
      this.currentMa = Math.max(0, value);
      if (this.variant === 'piezo-buzzer') {
        this.buzzerActive = this.currentMa > 1.0;
        this.syncSoundRingsStatic();
      }
      if (this.currentMa <= 0.1) this.updateElectronPositions();
    } else if (name === 'ledState' && typeof value === 'string') {
      const [bStr, effStr] = value.split(':');
      this.led?.setState(Number(bStr) || 0, (effStr as FaultVisualEffect) || 'none', lowPower);
    }
    this.ctx?.requestRender();
  }

  private syncSoundRingsStatic(): void {
    if (!this.soundRingMat) return;
    this.soundRings.forEach((r, idx) => {
      r.visible = this.buzzerActive;
      if (this.buzzerActive) {
        r.scale.setScalar(0.85 + idx * 0.42);
      }
    });
    this.soundRingMat.opacity = this.buzzerActive ? 0.55 : 0;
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
        let t = (slot / perWire + this.electronPhase) % 1;
        if (t < 0) t += 1;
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
    let animating = false;

    if (this.led?.updateSmoke(dt, this.ctx.reducedMotion)) animating = true;
    if (this.fuse?.updateBlowSmoke(dt, this.ctx.reducedMotion)) animating = true;

    if (this.ctx.reducedMotion) return animating;

    if (this.motor && Math.abs(this.motorRpm) > 10) {
      const sign = this.reverseDir ? -1 : 1;
      this.motor.rotor.rotation.y += sign * (Math.abs(this.motorRpm) / 60) * Math.PI * 0.4 * dt;
      animating = true;
    }

    if (this.buzzerActive && this.soundRings.length > 0 && this.soundRingMat) {
      this.soundClock += dt;
      this.soundRingMat.opacity = 0.65;
      this.soundRings.forEach((r, idx) => {
        const phase = (this.soundClock * 1.4 + idx * 0.33) % 1;
        const s = 0.65 + phase * 1.65;
        r.scale.setScalar(s);
        r.position.y = (this.variant === 'distance-alert' ? 1.65 : 1.95) + phase * 0.9;
      });
      animating = true;
    }

    if (this.currentMa > 0.15) {
      const speed = Math.min(2.2, 0.08 + (this.currentMa / 20) * 0.65);
      const dir = this.reverseDir ? -1 : 1;
      this.electronPhase = (this.electronPhase + dir * dt * speed) % 1;
      this.updateElectronPositions();
      animating = true;
    }

    return animating;
  }

  public dispose(): void {
    if (this.root && this.ctx) this.ctx.scene.remove(this.root);
    this.resistor?.dispose();
    this.led?.dispose();
    this.fuse?.dispose();
    this.bjt?.dispose();
    this.sunMat?.dispose();
    this.soundRingMat?.dispose();
    this.polarityMat?.dispose();
    this.wires.forEach((w) => w.dispose());
    this.electronMesh?.dispose();
    this.wires = [];
    this.soundRings = [];
    this.sw = null;
    this.resistor = null;
    this.led = null;
    this.motor = null;
    this.fuse = null;
    this.bjt = null;
    this.sunOrb = null;
    this.sunMat = null;
    this.soundRingMat = null;
    this.obstacleMesh = null;
    this.servoArmPivot = null;
    this.polarityMat = null;
    this.electronMesh = null;
    this.root = null;
    this.ctx = null;
  }
}
