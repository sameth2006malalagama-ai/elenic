// Rule 4: StageEngine — Vanilla Three.js renderer with:
// - Warm #f8f1e6 background & soft shadows
// - DPR capped at 2
// - Render-on-demand when nothing is animating
// - Automatic pause when browser tab is hidden (document.hidden)
// - Full scene disposal on lesson switch
// - Keyboard WASD pan, Q/E rotate, +/- zoom, R reset + mouse/touch drag/orbit/pinch

import * as THREE from 'three';
import type { LessonSceneModule } from './types.ts';

export interface StageEngineOptions {
  container: HTMLElement;
  reducedMotion: boolean;
  lowPowerMode?: boolean;
  onWebGLUnavailable: () => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
  onPinClick?: (pinRef: string) => void;
  onWireClick?: (wireId: string) => void;
  onPartClick?: (partId: string) => void;
  onFootprintClick?: (footprintPartId: string) => void;
}

export class StageEngine {
  private container: HTMLElement;
  private onContextLostCb?: () => void;
  private onContextRestoredCb?: () => void;
  private onPinClickCb?: (pinRef: string) => void;
  private onWireClickCb?: (wireId: string) => void;
  private onPartClickCb?: (partId: string) => void;
  private onFootprintClickCb?: (footprintPartId: string) => void;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0 };
  private keyLight: THREE.DirectionalLight | null = null;
  private fillLight: THREE.DirectionalLight | null = null;
  private activeModule: LessonSceneModule | null = null;
  private contextLost = false;

  private reducedMotion: boolean;
  private lowPowerMode: boolean;
  private rafId: number | null = null;
  private lastTime = 0;
  private dirty = true;
  private disposed = false;

  // Damped spherical camera state
  private target = new THREE.Vector3(0, 0.7, 0);
  private desiredTarget = new THREE.Vector3(0, 0.7, 0);
  private spherical = { radius: 13.5, theta: 0.0, phi: 0.92 };
  private desiredSpherical = { radius: 13.5, theta: 0.0, phi: 0.92 };

  private keys = new Set<string>();
  private dragging = false;
  private dragButton = 0;
  private lastPointer = { x: 0, y: 0 };
  private pinchDist: number | null = null;

  constructor(opts: StageEngineOptions) {
    this.container = opts.container;
    this.reducedMotion = opts.reducedMotion;
    this.lowPowerMode = Boolean(opts.lowPowerMode);
    this.onContextLostCb = opts.onContextLost;
    this.onContextRestoredCb = opts.onContextRestored;
    this.onPinClickCb = opts.onPinClick;
    this.onWireClickCb = opts.onWireClick;
    this.onPartClickCb = opts.onPartClick;
    this.onFootprintClickCb = opts.onFootprintClick;

    if (!this.checkWebGL()) {
      opts.onWebGLUnavailable();
      return;
    }

    this.initRenderer();
    this.bindEvents();
    this.requestRender();
  }

  private checkWebGL(): boolean {
    try {
      const canvas = document.createElement('canvas');
      return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
    } catch {
      return false;
    }
  }

  private initRenderer(): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf8f1e6);
    this.scene.fog = new THREE.FogExp2(0xf8f1e6, 0.015);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    this.syncCamera();

    this.renderer = new THREE.WebGLRenderer({ antialias: !this.lowPowerMode, powerPreference: this.lowPowerMode ? 'low-power' : 'high-performance' });
    // Rule 4: Cap DPR at 2 (or 1 in low-power mode) for 60fps on mid-range phones
    this.renderer.setPixelRatio(this.lowPowerMode ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.lowPowerMode;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    // Warm toy workbench lighting
    const ambient = new THREE.AmbientLight(0xfff8eb, 1.35);
    this.scene.add(ambient);

    this.keyLight = new THREE.DirectionalLight(0xfffcf5, 1.75);
    this.keyLight.position.set(8, 16, 10);
    this.keyLight.castShadow = !this.lowPowerMode;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 36;
    this.keyLight.shadow.camera.left = -9;
    this.keyLight.shadow.camera.right = 9;
    this.keyLight.shadow.camera.top = 9;
    this.keyLight.shadow.camera.bottom = -9;
    this.keyLight.shadow.bias = -0.001;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0xfde8cd, 0.65);
    this.fillLight.position.set(-9, 8, -7);
    this.fillLight.visible = !this.lowPowerMode;
    this.scene.add(this.fillLight);
  }

  public loadScene(module: LessonSceneModule): void {
    if (!this.scene) return;
    // Rule 4: Dispose previous lesson scene cleanly on lesson change
    if (this.activeModule) {
      this.activeModule.dispose();
      this.activeModule = null;
    }
    this.activeModule = module;
    this.activeModule.init({
      scene: this.scene,
      requestRender: () => this.requestRender(),
      reducedMotion: this.reducedMotion
    });
    this.resetCamera();
    this.requestRender();
  }

  public setParam(name: string, value: number | boolean | string): void {
    this.activeModule?.setParam(name, value);
    this.requestRender();
  }

  public setReducedMotion(value: boolean): void {
    this.reducedMotion = value;
    this.requestRender();
  }

  public setLowPowerMode(enabled: boolean): void {
    this.lowPowerMode = enabled;
    if (this.renderer) {
      this.renderer.setPixelRatio(enabled ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = !enabled;
      this.renderer.shadowMap.needsUpdate = true;
    }
    if (this.keyLight) this.keyLight.castShadow = !enabled;
    if (this.fillLight) this.fillLight.visible = !enabled;
    this.requestRender();
  }

  public resetCamera(): void {
    this.desiredTarget.set(0, 0.7, 0);
    this.desiredSpherical = { radius: 13.5, theta: 0.0, phi: 0.92 };
    this.requestRender();
  }

  public requestRender(): void {
    this.dirty = true;
    if (this.disposed || this.contextLost || document.hidden) return;
    if (this.rafId === null) {
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  public transitionCameraTo(target: { x: number; y: number; z: number }, spherical: { radius: number; theta: number; phi: number }): void {
    this.desiredTarget.set(target.x, target.y, target.z);
    this.desiredSpherical = { ...spherical };
    this.requestRender();
  }

  private tick = (now: number): void => {
    this.rafId = null;
    if (this.disposed || this.contextLost || document.hidden || !this.renderer || !this.scene || !this.camera) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    const cameraMoved = this.updateCamera(dt);
    const sceneAnimating = this.activeModule ? this.activeModule.update(dt) : false;

    if (this.dirty || cameraMoved || sceneAnimating) {
      this.renderer.render(this.scene, this.camera);
      this.dirty = false;
    }

    // Render-on-demand: only schedule next animation frame if something is still moving
    if (cameraMoved || sceneAnimating || this.keys.size > 0) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  private updateCamera(dt: number): boolean {
    if (this.keys.size > 0) {
      const pan = 5.5 * dt;
      const rot = 1.6 * dt;
      const cosT = Math.cos(this.desiredSpherical.theta);
      const sinT = Math.sin(this.desiredSpherical.theta);

      if (this.keys.has('w') || this.keys.has('arrowup')) {
        this.desiredTarget.x -= sinT * pan;
        this.desiredTarget.z -= cosT * pan;
      }
      if (this.keys.has('s') || this.keys.has('arrowdown')) {
        this.desiredTarget.x += sinT * pan;
        this.desiredTarget.z += cosT * pan;
      }
      if (this.keys.has('a') || this.keys.has('arrowleft')) {
        this.desiredTarget.x -= cosT * pan;
        this.desiredTarget.z += sinT * pan;
      }
      if (this.keys.has('d') || this.keys.has('arrowright')) {
        this.desiredTarget.x += cosT * pan;
        this.desiredTarget.z -= sinT * pan;
      }
      if (this.keys.has('q')) this.desiredSpherical.theta -= rot;
      if (this.keys.has('e')) this.desiredSpherical.theta += rot;
      if (this.keys.has('=') || this.keys.has('+')) {
        this.desiredSpherical.radius = Math.max(6.5, this.desiredSpherical.radius - 7 * dt);
      }
      if (this.keys.has('-')) {
        this.desiredSpherical.radius = Math.min(22, this.desiredSpherical.radius + 7 * dt);
      }
      this.clampTarget();
    }

    const alpha = this.reducedMotion ? 1 : Math.min(1, dt * 9);
    const prevDist =
      this.target.distanceToSquared(this.desiredTarget) +
      Math.abs(this.spherical.radius - this.desiredSpherical.radius) +
      Math.abs(this.spherical.theta - this.desiredSpherical.theta) +
      Math.abs(this.spherical.phi - this.desiredSpherical.phi);

    if (prevDist < 0.0002 && this.keys.size === 0) {
      return false;
    }

    this.target.lerp(this.desiredTarget, alpha);
    this.spherical.radius += (this.desiredSpherical.radius - this.spherical.radius) * alpha;
    this.spherical.theta += (this.desiredSpherical.theta - this.spherical.theta) * alpha;
    this.spherical.phi += (this.desiredSpherical.phi - this.spherical.phi) * alpha;
    this.syncCamera();
    return true;
  }

  private syncCamera(): void {
    if (!this.camera) return;
    const { radius, theta, phi } = this.spherical;
    this.camera.position.set(
      this.target.x + radius * Math.sin(phi) * Math.sin(theta),
      this.target.y + radius * Math.cos(phi),
      this.target.z + radius * Math.sin(phi) * Math.cos(theta)
    );
    this.camera.lookAt(this.target);
  }

  private clampTarget(): void {
    this.desiredTarget.x = Math.max(-6, Math.min(6, this.desiredTarget.x));
    this.desiredTarget.z = Math.max(-4.5, Math.min(4.5, this.desiredTarget.z));
  }

  private onResize = (): void => {
    if (!this.renderer || !this.camera) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.requestRender();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    } else {
      this.requestRender();
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.dragging = true;
    this.dragButton = e.button;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.lastPointer = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastPointer.x;
    const dy = e.clientY - this.lastPointer.y;
    this.lastPointer = { x: e.clientX, y: e.clientY };

    if (this.dragButton === 2 || e.shiftKey) {
      this.desiredSpherical.theta -= dx * 0.0075;
      this.desiredSpherical.phi = Math.max(0.35, Math.min(1.38, this.desiredSpherical.phi - dy * 0.0065));
    } else {
      const speed = this.desiredSpherical.radius * 0.0012;
      const cosT = Math.cos(this.desiredSpherical.theta);
      const sinT = Math.sin(this.desiredSpherical.theta);
      this.desiredTarget.x -= (dx * cosT + dy * sinT) * speed;
      this.desiredTarget.z -= (dy * cosT - dx * sinT) * speed;
      this.clampTarget();
    }
    this.requestRender();
  };

  /** Raycasts a viewport client (x, y) coordinate for a 3D footprint pad (used by mouse/touch drag-and-drop) */
  public hitTestFootprintAt(clientX: number, clientY: number): string | null {
    if (!this.renderer || !this.camera || !this.scene) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
      return null;
    }
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.scene.children, true);
    for (const hit of hits) {
      let obj: THREE.Object3D | null = hit.object;
      while (obj) {
        if (typeof obj.userData?.footprintPartId === 'string') {
          return obj.userData.footprintPartId;
        }
        obj = obj.parent;
      }
    }
    return null;
  }

  private onPointerUp = (e: PointerEvent): void => {
    const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    this.dragging = false;
    if (moved < 6 && e.button === 0 && this.renderer && this.camera && this.scene) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.raycaster.setFromCamera(ndc, this.camera);
      const hits = this.raycaster.intersectObjects(this.scene.children, true);
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object;
        while (obj) {
          if (typeof obj.userData?.footprintPartId === 'string') {
            this.onFootprintClickCb?.(obj.userData.footprintPartId);
            return;
          }
          if (typeof obj.userData?.pinRef === 'string') {
            this.onPinClickCb?.(obj.userData.pinRef);
            return;
          }
          if (typeof obj.userData?.wireId === 'string') {
            this.onWireClickCb?.(obj.userData.wireId);
            return;
          }
          if (typeof obj.userData?.partId === 'string') {
            this.onPartClickCb?.(obj.userData.partId);
            return;
          }
          obj = obj.parent;
        }
      }
    }
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.desiredSpherical.radius = Math.max(6.5, Math.min(22, this.desiredSpherical.radius + e.deltaY * 0.01));
    this.requestRender();
  };

  private onTouchStart = (e: TouchEvent): void => {
    if (e.touches.length === 2) {
      this.pinchDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
    }
  };

  private onTouchMove = (e: TouchEvent): void => {
    if (e.touches.length === 2 && this.pinchDist !== null) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const delta = this.pinchDist - dist;
      this.pinchDist = dist;
      this.desiredSpherical.radius = Math.max(6.5, Math.min(22, this.desiredSpherical.radius + delta * 0.03));
      this.requestRender();
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    const k = e.key.toLowerCase();
    if (k === 'r') {
      this.resetCamera();
      return;
    }
    if (['w', 'a', 's', 'd', 'q', 'e', '+', '=', '-', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      this.keys.add(k);
      this.requestRender();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase());
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.onContextLostCb?.();
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    this.onResize();
    this.onContextRestoredCb?.();
    this.requestRender();
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private bindEvents(): void {
    const dom = this.renderer?.domElement;
    if (!dom) return;
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    dom.addEventListener('webglcontextlost', this.onContextLost, false);
    dom.addEventListener('webglcontextrestored', this.onContextRestored, false);
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('touchstart', this.onTouchStart, { passive: true });
    dom.addEventListener('touchmove', this.onTouchMove, { passive: true });
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.activeModule?.dispose();
    this.activeModule = null;

    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);

    const dom = this.renderer?.domElement;
    if (dom) {
      dom.removeEventListener('webglcontextlost', this.onContextLost);
      dom.removeEventListener('webglcontextrestored', this.onContextRestored);
      dom.removeEventListener('pointerdown', this.onPointerDown);
      dom.removeEventListener('wheel', this.onWheel);
      dom.removeEventListener('contextmenu', this.onContextMenu);
      dom.removeEventListener('touchstart', this.onTouchStart);
      dom.removeEventListener('touchmove', this.onTouchMove);
    }

    this.renderer?.dispose();
    this.renderer = null;
  }
}
