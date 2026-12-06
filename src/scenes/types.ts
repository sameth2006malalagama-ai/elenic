// Rule 2: Every lesson's 3D scene module implements init(ctx), setParam(name, value), update(dt), dispose().
// Scene modules NEVER touch the DOM.

import type * as THREE from 'three';

export interface SceneContext {
  scene: THREE.Scene;
  requestRender: () => void;
  readonly reducedMotion: boolean;
  readonly lowPowerMode: boolean;
}

export interface LessonSceneModule {
  readonly id: string;
  init(ctx: SceneContext): void;
  setParam(name: string, value: number | boolean | string): void;
  /**
   * Returns true if the scene is actively animating and needs another frame,
   * or false when static so the StageEngine can sleep (render-on-demand).
   */
  update(dt: number): boolean;
  dispose(): void;
}
