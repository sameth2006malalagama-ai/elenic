// Rule 1: Lessons are DATA (src/content/lessons/*.ts) using i18n keys only.

import type { ChapterId } from '../chapters.ts';
import type { I18nKey } from '../../i18n/index.ts';
import type { CircuitNetlist, StepResult } from '../../sim/types.ts';

export type LessonTabId = 'overview' | 'parts' | 'circuit' | 'maths';

export type SliderParamKey =
  | 'voltageV'
  | 'resistanceOhms'
  | 'capacitanceUf'
  | 'wiperPct'
  | 'baseDrivePct'
  | 'dutyCyclePct'
  | 'lightPct'
  | 'servoAngle'
  | 'distanceCm';

export type ToggleParamKey = 'switchClosed' | 'switchBClosed' | 'reversePolarity';

export interface LessonSliderControl {
  kind: 'slider';
  param: SliderParamKey;
  labelKey: I18nKey;
  min: number;
  max: number;
  step: number;
  unit: string;
  defaultValue: number;
}

export interface LessonToggleControl {
  kind: 'toggle';
  param: ToggleParamKey;
  labelKey: I18nKey;
  defaultValue: boolean;
}

export type LessonControlDef = LessonSliderControl | LessonToggleControl;

export interface LessonParamsState {
  voltageV: number;
  resistanceOhms: number;
  capacitanceUf: number;
  wiperPct: number;
  baseDrivePct: number;
  dutyCyclePct: number;
  lightPct: number;
  servoAngle: number;
  distanceCm: number;
  switchClosed: boolean;
  switchBClosed: boolean;
  reversePolarity: boolean;
  /** Tracks whether learner experienced the "make it go wrong" fault moment */
  triggeredFault: boolean;
}

export interface LessonData {
  id: string;
  slug: string;
  order: number;
  chapter: ChapterId;
  sceneId: string;
  titleKey: I18nKey;
  hookKey: I18nKey;
  analogyKey: I18nKey;
  controls: readonly LessonControlDef[];
  buildNetlist: (params: LessonParamsState) => CircuitNetlist;
  checkTask: (params: LessonParamsState, sim: StepResult) => boolean;
  tabs: {
    overviewKey: I18nKey;
    partsKey: I18nKey;
    circuitKey: I18nKey;
    mathsKey: I18nKey;
    partsIds: string[];
    mathsFormula: string;
  };
  taskKey: I18nKey;
  wrongMomentKey?: I18nKey;
  recapKey: I18nKey;
  nextSlug: string | null;
}
