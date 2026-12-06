// Pure TypeScript Standard Electronic Component Definitions & Factory Helpers (ZERO Three.js imports)

import type { CircuitComponent, ComponentParams, ComponentType } from './types.ts';

export interface ComponentSpecTemplate {
  type: ComponentType;
  defaultLabel: string;
  pins: readonly string[];
  defaultParams: ComponentParams;
}

export const COMPONENT_TEMPLATES: Record<ComponentType, ComponentSpecTemplate> = {
  battery: {
    type: 'battery',
    defaultLabel: '9V Battery',
    pins: ['pos', 'neg'],
    defaultParams: { voltageV: 9.0 }
  },
  resistor: {
    type: 'resistor',
    defaultLabel: 'Resistor',
    pins: ['a', 'b'],
    defaultParams: { resistanceOhms: 330 }
  },
  led: {
    type: 'led',
    defaultLabel: '5mm LED',
    pins: ['anode', 'cathode'],
    defaultParams: { forwardVoltageV: 2.0, maxCurrentMa: 25 }
  },
  switch: {
    type: 'switch',
    defaultLabel: 'Toggle Switch',
    pins: ['in', 'out'],
    defaultParams: { closed: true }
  },
  capacitor: {
    type: 'capacitor',
    defaultLabel: 'Electrolytic Capacitor',
    pins: ['pos', 'neg'],
    defaultParams: { capacitanceUf: 1000 }
  },
  potentiometer: {
    type: 'potentiometer',
    defaultLabel: 'Potentiometer',
    pins: ['a', 'wiper', 'b'],
    defaultParams: { resistanceOhms: 1000, wiperRatio: 0.5 }
  },
  fuse: {
    type: 'fuse',
    defaultLabel: 'Glass Fuse',
    pins: ['a', 'b'],
    defaultParams: { fuseRatingMa: 50, resistanceOhms: 0.5 }
  },
  motor: {
    type: 'motor',
    defaultLabel: 'DC Motor',
    pins: ['pos', 'neg'],
    defaultParams: { resistanceOhms: 40 }
  },
  buzzer: {
    type: 'buzzer',
    defaultLabel: 'Piezo Buzzer',
    pins: ['pos', 'neg'],
    defaultParams: { resistanceOhms: 450, frequencyHz: 660 }
  },
  ldr: {
    type: 'ldr',
    defaultLabel: 'Photoresistor (LDR)',
    pins: ['a', 'b'],
    defaultParams: { lightPct: 70 }
  }
};

export function createComponent(
  id: string,
  type: ComponentType,
  overrides?: { label?: string; params?: Partial<ComponentParams> }
): CircuitComponent {
  const tpl = COMPONENT_TEMPLATES[type];
  return {
    id,
    type,
    label: overrides?.label ?? tpl.defaultLabel,
    pins: [...tpl.pins],
    params: { ...tpl.defaultParams, ...(overrides?.params ?? {}) }
  };
}

/** Computes LDR resistance in Ohms from 0..100% illumination */
export function computeLdrResistance(lightPct: number): number {
  const clamped = Math.max(0, Math.min(100, lightPct));
  return Math.round(200 + Math.pow(1 - clamped / 100, 2.2) * 14800);
}
