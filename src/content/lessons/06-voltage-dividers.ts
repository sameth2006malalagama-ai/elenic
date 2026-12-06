import { createComponent } from '../../sim/components.ts';
import type { LessonData } from './types.ts';

// Chapter 2 — Lesson 6 (Chapter 2 Capstone): Voltage Dividers & Potentiometer Dimmer
export const lesson06VoltageDividers: LessonData = {
  id: 'lesson-06',
  slug: 'voltage-dividers',
  order: 6,
  chapter: 'ch2',
  sceneId: 'ch2-divider',
  titleKey: 'lessons.voltageDividers.title',
  hookKey: 'lessons.voltageDividers.hook',
  analogyKey: 'lessons.voltageDividers.analogy',
  controls: [
    { kind: 'slider', param: 'voltageV', labelKey: 'controls.supplyVoltage', min: 5, max: 12, step: 1, unit: 'V', defaultValue: 9.0 },
    { kind: 'slider', param: 'wiperPct', labelKey: 'controls.potDial', min: 15, max: 100, step: 5, unit: '%', defaultValue: 30 }
  ],
  buildNetlist: (p) => ({
    components: [
      createComponent('bat1', 'battery', { params: { voltageV: p.voltageV } }),
      createComponent('pot1', 'potentiometer', {
        params: { resistanceOhms: 1000, wiperRatio: Math.max(0.15, (105 - p.wiperPct) / 100) }
      }),
      createComponent('led1', 'led', { params: { forwardVoltageV: 2.0, maxCurrentMa: 25 } })
    ],
    wires: [
      { id: 'w1', from: 'bat1:pos', to: 'pot1:a' },
      { id: 'w2', from: 'pot1:wiper', to: 'led1:anode' },
      { id: 'w3', from: 'led1:cathode', to: 'bat1:neg' }
    ]
  }),
  checkTask: (p, sim) => p.wiperPct >= 50 && p.wiperPct <= 70 && sim.valid && sim.faults.length === 0,
  tabs: {
    overviewKey: 'lessons.voltageDividers.analogy',
    partsKey: 'lessons.voltageDividers.parts',
    circuitKey: 'lessons.voltageDividers.circuit',
    mathsKey: 'lessons.voltageDividers.maths',
    partsIds: ['battery-9v', 'potentiometer', 'led-5mm'],
    mathsFormula: 'Vout = Vin × (R₂ / (R₁ + R₂))'
  },
  taskKey: 'lessons.voltageDividers.task',
  recapKey: 'lessons.voltageDividers.recap',
  nextSlug: 'transistor-switch'
};
