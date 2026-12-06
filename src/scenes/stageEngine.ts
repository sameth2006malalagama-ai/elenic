// Rule 4: StageEngine — Vanilla Three.js renderer with:
// - Warm #f8f1e6 background & soft shadows
// - DPR capped at 2
// - Render-on-demand when nothing is animating
// - Automatic pause when browser tab is hidden (document.hidden)
// - Full scene disposal on lesson switch
// - Keyboard WASD pan, Q/E rotate, +/- zoom, R reset + mouse/touch drag/orbit/pinch

import * as THREE from 'three';
import type { LessonSceneModule } from './types.ts';

export interface StageCallout {
  title: string;
  detail: string;
  x: number;
  y: number;
  pinned: boolean;
}

export interface StageVisibleInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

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
  onPartHover?: (partId: string | null) => void;
  onFootprintClick?: (footprintPartId: string) => void;
  onCalloutChange?: (callout: StageCallout | null) => void;
}

export class StageEngine {
  private container: HTMLElement;
  private onContextLostCb?: () => void;
  private onContextRestoredCb?: () => void;
  private onPinClickCb?: (pinRef: string) => void;
  private onWireClickCb?: (wireId: string) => void;
  private onPartClickCb?: (partId: string) => void;
  private onPartHoverCb?: (partId: string | null) => void;
  private onFootprintClickCb?: (footprintPartId: string) => void;
  private onCalloutChangeCb?: (callout: StageCallout | null) => void;
  private hoveredCalloutObj: THREE.Object3D | null = null;
  private pinnedCalloutObj: THREE.Object3D | null = null;
  private highlightRing: THREE.Mesh | null = null;
  private highlightRingMat: THREE.MeshBasicMaterial | null = null;
  private lastHoverRaycast = 0;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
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

  // Damped spherical camera state (framed closely so procedural parts fill the stage)
  private target = new THREE.Vector3(0, 0.9, 0);
  private desiredTarget = new THREE.Vector3(0, 0.9, 0);
  private spherical = { radius: 8.6, theta: 0.0, phi: 0.86 };
  private desiredSpherical = { radius: 8.6, theta: 0.0, phi: 0.86 };

  private keys = new Set<string>();
  private dragging = false;
  private dragButton = 0;
  private lastPointer = { x: 0, y: 0 };
  private pinchDist: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private viewOffset = { x: 0, y: 0 }; // Current normalized viewport shift (-0.5..0.5)
  private desiredViewOffset = { x: 0, y: 0 }; // Target normalized shift for smooth animated transitions
  private visibleInsets: StageVisibleInsets = { top: 0, right: 0, bottom: 0, left: 0 };
  private maxZoomRadius = 48;

  constructor(opts: StageEngineOptions) {
    this.container = opts.container;
    this.reducedMotion = opts.reducedMotion;
    this.lowPowerMode = Boolean(opts.lowPowerMode);
    this.onContextLostCb = opts.onContextLost;
    this.onContextRestoredCb = opts.onContextRestored;
    this.onPinClickCb = opts.onPinClick;
    this.onWireClickCb = opts.onWireClick;
    this.onPartClickCb = opts.onPartClick;
    this.onPartHoverCb = opts.onPartHover;
    this.onFootprintClickCb = opts.onFootprintClick;
    this.onCalloutChangeCb = opts.onCalloutChange;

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
    this.scene.background = new THREE.Color(0x231c18);
    this.scene.fog = new THREE.FogExp2(0x231c18, 0.016);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    this.syncCamera();

    this.renderer = new THREE.WebGLRenderer({ antialias: !this.lowPowerMode, powerPreference: this.lowPowerMode ? 'low-power' : 'high-performance' });
    // Rule 4: Cap DPR at 2 (or 1 in low-power mode) for 60fps on mid-range phones
    this.renderer.setPixelRatio(this.lowPowerMode ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.lowPowerMode;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    // Lightweight procedural studio softbox environment so metallic leads, brass, steel & glossy domes gleam
    this.initStudioEnvironment();

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    // Warm Dusk Lab studio lighting: warm tungsten desk lamp + cool teal lab rim light
    const ambient = new THREE.AmbientLight(0xffe9cf, 1.08);
    this.scene.add(ambient);

    this.keyLight = new THREE.DirectionalLight(0xfff3df, 2.05);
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

    this.fillLight = new THREE.DirectionalLight(0x64dfdf, 0.72);
    this.fillLight.position.set(-9, 8, -7);
    this.fillLight.visible = !this.lowPowerMode;
    this.scene.add(this.fillLight);

    // Bidirectional highlight ring (highlights matching 3D part when hovering/tapping a schematic symbol)
    this.highlightRingMat = new THREE.MeshBasicMaterial({ color: 0x3fe0c5, transparent: true, opacity: 0.92 });
    this.highlightRing = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.08, 12, 32), this.highlightRingMat);
    this.highlightRing.rotation.x = Math.PI / 2;
    this.highlightRing.visible = false;
    this.scene.add(this.highlightRing);
  }

  public setHighlightedPart(partId: string | null): void {
    if (!this.scene || !this.highlightRing) return;
    if (!partId) {
      this.highlightRing.visible = false;
      this.requestRender();
      return;
    }
    let found: THREE.Object3D | null = null;
    this.scene.traverse((obj) => {
      if (!found && obj.visible && obj.userData?.partId === partId) {
        found = obj;
      }
    });
    if (!found) {
      this.highlightRing.visible = false;
      this.requestRender();
      return;
    }
    const box = new THREE.Box3().setFromObject(found);
    const center = new THREE.Vector3();
    box.getCenter(center);
    this.highlightRing.position.set(center.x, 0.2, center.z);
    this.highlightRing.visible = true;
    this.requestRender();
  }

  private initStudioEnvironment(): void {
    if (!this.renderer || !this.scene) return;
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0xf6efe4);

      const panelGeo = new THREE.PlaneGeometry(10, 10);
      const topMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
      const warmMat = new THREE.MeshBasicMaterial({ color: 0xffe8cc, side: THREE.DoubleSide });
      const coolMat = new THREE.MeshBasicMaterial({ color: 0xdfe8f6, side: THREE.DoubleSide });

      const topPanel = new THREE.Mesh(panelGeo, topMat);
      topPanel.position.set(0, 8, 0);
      topPanel.rotation.x = Math.PI / 2;

      const leftPanel = new THREE.Mesh(panelGeo, warmMat);
      leftPanel.position.set(-9, 4, 4);
      leftPanel.lookAt(0, 0, 0);

      const rightPanel = new THREE.Mesh(panelGeo, coolMat);
      rightPanel.position.set(9, 4, -3);
      rightPanel.lookAt(0, 0, 0);

      envScene.add(topPanel, leftPanel, rightPanel);
      this.envRenderTarget = pmrem.fromScene(envScene, 0.04);
      this.scene.environment = this.envRenderTarget.texture;

      panelGeo.dispose();
      topMat.dispose();
      warmMat.dispose();
      coolMat.dispose();
      pmrem.dispose();
    } catch {
      // Ignore if WebGL PMREM is unsupported on a legacy GPU
    }
  }

  public loadScene(module: LessonSceneModule): void {
    if (!this.scene) return;
    // Rule 4: Dispose previous lesson scene cleanly on lesson change
    if (this.activeModule) {
      this.activeModule.dispose();
      this.activeModule = null;
    }
    this.hoveredCalloutObj = null;
    this.pinnedCalloutObj = null;
    if (this.highlightRing) this.highlightRing.visible = false;
    this.onCalloutChangeCb?.(null);
    const engine = this;
    this.activeModule = module;
    this.activeModule.init({
      scene: this.scene,
      requestRender: () => this.requestRender(),
      get reducedMotion() {
        return engine.reducedMotion;
      },
      get lowPowerMode() {
        return engine.lowPowerMode;
      }
    });
    this.fitToVisibleRect(false);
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
    this.fitToVisibleRect(true);
    this.requestRender();
  }

  /**
   * Sets the unobstructed stage insets (pixels occupied by HUD, floating buttons, or mobile bottom sheet)
   * and smoothly fits the active 3D model's bounding box into the visible rectangle with comfortable padding.
   */
  public setVisibleInsets(insets: StageVisibleInsets, refit = true): void {
    this.visibleInsets = { ...insets };
    if (refit) {
      this.fitToVisibleRect(true);
    } else {
      this.updateDesiredViewOffsetFromInsets();
    }
    this.requestRender();
  }

  private updateDesiredViewOffsetFromInsets(): { fullW: number; fullH: number; visW: number; visH: number } {
    const fullW = Math.max(1, this.container.clientWidth || window.innerWidth);
    const fullH = Math.max(1, this.container.clientHeight || window.innerHeight);
    const left = Math.max(0, Math.min(fullW * 0.4, this.visibleInsets.left));
    const right = Math.max(0, Math.min(fullW * 0.4, this.visibleInsets.right));
    const top = Math.max(0, Math.min(fullH * 0.45, this.visibleInsets.top));
    const bottom = Math.max(0, Math.min(fullH * 0.85, this.visibleInsets.bottom));

    const visW = Math.max(80, fullW - left - right);
    const visH = Math.max(80, fullH - top - bottom);
    const visCenterX = left + visW / 2;
    const visCenterY = top + visH / 2;

    this.desiredViewOffset = {
      x: (fullW / 2 - visCenterX) / fullW,
      y: (fullH / 2 - visCenterY) / fullH
    };
    return { fullW, fullH, visW, visH };
  }

  private computeModelBoundingBox(): THREE.Box3 | null {
    if (!this.scene) return null;
    this.scene.updateMatrixWorld(true);

    const partsBox = new THREE.Box3();
    const fallbackBox = new THREE.Box3();
    const tempBox = new THREE.Box3();

    this.scene.traverse((obj) => {
      if (!obj.visible) return;
      if ((obj as THREE.Mesh).isMesh && !(obj as THREE.InstancedMesh).isInstancedMesh) {
        // Ignore contact shadow planes and workbench tray when fitting the hero circuit parts
        let isBase = false;
        let curr: THREE.Object3D | null = obj;
        while (curr) {
          if (curr.name === 'workbench-base') {
            isBase = true;
            break;
          }
          curr = curr.parent;
        }
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && mesh.geometry.type === 'PlaneGeometry' && mesh.renderOrder === 1) {
          return;
        }
        tempBox.setFromObject(mesh);
        if (!tempBox.isEmpty()) {
          fallbackBox.union(tempBox);
          if (!isBase) {
            partsBox.union(tempBox);
          }
        }
      }
    });

    if (!partsBox.isEmpty()) return partsBox;
    if (!fallbackBox.isEmpty()) return fallbackBox;
    return null;
  }

  /**
   * Computes camera target and spherical distance so the entire 3D model bounding box fits
   * inside the visible stage rectangle with comfortable padding (zero cropping in portrait or landscape).
   */
  public fitToVisibleRect(animate = true): void {
    const { fullH, visW, visH } = this.updateDesiredViewOffsetFromInsets();
    const box = this.computeModelBoundingBox();

    const theta = 0.0;
    const phi = 0.86;
    const center = new THREE.Vector3(0, 0.9, 0);
    let radius = 9.2;

    if (box && this.camera) {
      box.getCenter(center);

      // Camera basis vectors for viewing direction (theta, phi)
      const camDir = new THREE.Vector3(
        Math.sin(phi) * Math.sin(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.cos(theta)
      ).normalize();
      const worldUp = new THREE.Vector3(0, 1, 0);
      const camRight = new THREE.Vector3().crossVectors(worldUp, camDir).normalize();
      const camUp = new THREE.Vector3().crossVectors(camDir, camRight).normalize();

      const min = box.min;
      const max = box.max;
      let halfW = 0;
      let halfH = 0;
      let halfDepth = 0;
      const corner = new THREE.Vector3();
      const rel = new THREE.Vector3();

      for (let ix = 0; ix < 2; ix++) {
        for (let iy = 0; iy < 2; iy++) {
          for (let iz = 0; iz < 2; iz++) {
            corner.set(ix ? max.x : min.x, iy ? max.y : min.y, iz ? max.z : min.z);
            rel.subVectors(corner, center);
            halfW = Math.max(halfW, Math.abs(rel.dot(camRight)));
            halfH = Math.max(halfH, Math.abs(rel.dot(camUp)));
            halfDepth = Math.max(halfDepth, Math.abs(rel.dot(camDir)));
          }
        }
      }

      const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
      const tanHalfFov = Math.tan(vFovRad / 2);
      const padding = 1.2; // Comfortable breathing room on all sides

      const dVert = (halfH * padding) / (tanHalfFov * (visH / fullH)) + halfDepth * 0.85;
      const dHoriz = (halfW * padding) / (tanHalfFov * (visW / fullH)) + halfDepth * 0.85;
      radius = Math.max(5.2, Math.min(this.maxZoomRadius, Math.max(dVert, dHoriz)));
    }

    this.desiredTarget.copy(center);
    this.desiredSpherical = { radius, theta, phi };

    if (!animate || this.reducedMotion) {
      this.target.copy(this.desiredTarget);
      this.spherical = { ...this.desiredSpherical };
      this.viewOffset = { ...this.desiredViewOffset };
      this.syncCamera();
      this.applyCameraViewOffset();
    }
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

  /**
   * Offsets the projection frustum so the 3D model stays centered in the unobstructed region
   * (e.g., above a mobile bottom sheet, or centered after desktop dock resize).
   */
  public setViewOffset(normX: number, normY: number): void {
    this.desiredViewOffset = { x: normX, y: normY };
    if (this.reducedMotion) {
      this.viewOffset = { ...this.desiredViewOffset };
      this.applyCameraViewOffset();
    }
    this.requestRender();
  }

  private applyCameraViewOffset(): void {
    if (!this.camera || !this.renderer) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (Math.abs(this.viewOffset.x) < 0.001 && Math.abs(this.viewOffset.y) < 0.001) {
      this.camera.clearViewOffset();
    } else {
      this.camera.setViewOffset(w, h, this.viewOffset.x * w, this.viewOffset.y * h, w, h);
    }
    this.camera.updateProjectionMatrix();
  }

  public forceResize(): void {
    this.onResize();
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
      if (this.pinnedCalloutObj || this.hoveredCalloutObj) {
        this.emitActiveCallout();
      }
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
        this.desiredSpherical.radius = Math.max(4.8, this.desiredSpherical.radius - 7 * dt);
      }
      if (this.keys.has('-')) {
        this.desiredSpherical.radius = Math.min(this.maxZoomRadius, this.desiredSpherical.radius + 7 * dt);
      }
      this.clampTarget();
    }

    const alpha = this.reducedMotion ? 1 : Math.min(1, dt * 8.5);
    const prevDist =
      this.target.distanceToSquared(this.desiredTarget) +
      Math.abs(this.spherical.radius - this.desiredSpherical.radius) +
      Math.abs(this.spherical.theta - this.desiredSpherical.theta) +
      Math.abs(this.spherical.phi - this.desiredSpherical.phi) +
      Math.abs(this.viewOffset.x - this.desiredViewOffset.x) +
      Math.abs(this.viewOffset.y - this.desiredViewOffset.y);

    if (prevDist < 0.0002 && this.keys.size === 0) {
      return false;
    }

    this.target.lerp(this.desiredTarget, alpha);
    this.spherical.radius += (this.desiredSpherical.radius - this.spherical.radius) * alpha;
    this.spherical.theta += (this.desiredSpherical.theta - this.spherical.theta) * alpha;
    this.spherical.phi += (this.desiredSpherical.phi - this.spherical.phi) * alpha;
    this.viewOffset.x += (this.desiredViewOffset.x - this.viewOffset.x) * alpha;
    this.viewOffset.y += (this.desiredViewOffset.y - this.viewOffset.y) * alpha;
    this.syncCamera();
    this.applyCameraViewOffset();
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
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.renderer.setSize(w, h);
    this.fitToVisibleRect(true);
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

  private findCalloutObjectAt(clientX: number, clientY: number): THREE.Object3D | null {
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
        if (obj.visible && obj.userData?.callout?.title) {
          return obj;
        }
        obj = obj.parent;
      }
    }
    return null;
  }

  private emitActiveCallout(): void {
    if (!this.onCalloutChangeCb) return;
    const activeObj = this.pinnedCalloutObj ?? this.hoveredCalloutObj;
    if (!activeObj || !activeObj.visible || !this.camera || !this.renderer) {
      this.onCalloutChangeCb(null);
      return;
    }
    const meta = activeObj.userData?.callout as { title: string; detail?: string } | undefined;
    if (!meta?.title) {
      this.onCalloutChangeCb(null);
      return;
    }
    const box = new THREE.Box3().setFromObject(activeObj);
    const anchor = new THREE.Vector3();
    box.getCenter(anchor);
    anchor.y = box.max.y + 0.22;
    anchor.project(this.camera);

    if (anchor.z > 1) {
      this.onCalloutChangeCb(null);
      return;
    }

    const w = this.renderer.domElement.clientWidth || this.container.clientWidth || 1;
    const h = this.renderer.domElement.clientHeight || this.container.clientHeight || 1;
    const x = (anchor.x * 0.5 + 0.5) * w;
    const y = (-anchor.y * 0.5 + 0.5) * h;

    this.onCalloutChangeCb({
      title: meta.title,
      detail: meta.detail ?? '',
      x,
      y,
      pinned: Boolean(this.pinnedCalloutObj)
    });
    const hoveredPartId = typeof activeObj.userData?.partId === 'string' ? activeObj.userData.partId : null;
    this.onPartHoverCb?.(hoveredPartId);
  }

  private onPointerLeave = (): void => {
    this.hoveredCalloutObj = null;
    if (this.renderer) this.renderer.domElement.style.cursor = 'grab';
    this.onPartHoverCb?.(null);
    this.emitActiveCallout();
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.dragging) {
      if (e.pointerType === 'mouse' && this.renderer) {
        const now = performance.now();
        if (now - this.lastHoverRaycast > 40) {
          this.lastHoverRaycast = now;
          const hit = this.findCalloutObjectAt(e.clientX, e.clientY);
          this.hoveredCalloutObj = hit;
          this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
          this.emitActiveCallout();
        }
      }
      return;
    }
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
      let tappedCallout: THREE.Object3D | null = null;
      let dispatchedAction = false;
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object;
        while (obj) {
          if (!tappedCallout && obj.visible && obj.userData?.callout?.title) {
            tappedCallout = obj;
          }
          if (!dispatchedAction) {
            if (typeof obj.userData?.footprintPartId === 'string') {
              this.onFootprintClickCb?.(obj.userData.footprintPartId);
              dispatchedAction = true;
            } else if (typeof obj.userData?.pinRef === 'string') {
              this.onPinClickCb?.(obj.userData.pinRef);
              dispatchedAction = true;
            } else if (typeof obj.userData?.wireId === 'string') {
              this.onWireClickCb?.(obj.userData.wireId);
              dispatchedAction = true;
            } else if (typeof obj.userData?.partId === 'string') {
              this.onPartClickCb?.(obj.userData.partId);
              dispatchedAction = true;
            }
          }
          obj = obj.parent;
        }
        if (dispatchedAction && tappedCallout) break;
      }

      this.pinnedCalloutObj = tappedCallout === this.pinnedCalloutObj ? null : tappedCallout;
      this.emitActiveCallout();
    }
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.desiredSpherical.radius = Math.max(4.8, Math.min(this.maxZoomRadius, this.desiredSpherical.radius + e.deltaY * 0.01));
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
      this.desiredSpherical.radius = Math.max(4.8, Math.min(this.maxZoomRadius, this.desiredSpherical.radius + delta * 0.03));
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
    dom.addEventListener('pointerleave', this.onPointerLeave);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('touchstart', this.onTouchStart, { passive: true });
    dom.addEventListener('touchmove', this.onTouchMove, { passive: true });
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onResize());
      this.resizeObserver.observe(this.container);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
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
      dom.removeEventListener('pointerleave', this.onPointerLeave);
      dom.removeEventListener('wheel', this.onWheel);
      dom.removeEventListener('contextmenu', this.onContextMenu);
      dom.removeEventListener('touchstart', this.onTouchStart);
      dom.removeEventListener('touchmove', this.onTouchMove);
    }

    this.highlightRing?.geometry.dispose();
    this.highlightRingMat?.dispose();
    this.highlightRing = null;
    this.highlightRingMat = null;
    this.envRenderTarget?.dispose();
    this.envRenderTarget = null;
    this.renderer?.dispose();
    this.renderer = null;
  }
}
