import { createComponent } from '../../sim/components.ts';
import type { LessonData } from './types.ts';

// Chapter 2 — Lesson 5: Capacitors
export const lesson05Capacitor: LessonData = {
  id: 'lesson-05',
  slug: 'capacitor-water-tower',
  order: 5,
  chapter: 'ch2',
  sceneId: 'ch2-capacitor',
  titleKey: 'lessons.capacitor.title',
  hookKey: 'lessons.capacitor.hook',
  analogyKey: 'lessons.capacitor.analogy',
  controls: [
    { kind: 'toggle', param: 'switchClosed', labelKey: 'controls.chargeSwitch', defaultValue: true },
    { kind: 'slider', param: 'capacitanceUf', labelKey: 'controls.capacitorSize', min: 100, max: 2200, step: 100, unit: 'µF', defaultValue: 600 }
  ],
  buildNetlist: (p) => ({
    components: [
      createComponent('bat1', 'battery', { params: { voltageV: 9.0 } }),
      createComponent('sw1', 'switch', { params: { closed: p.switchClosed } }),
      createComponent('c1', 'capacitor', { params: { capacitanceUf: p.capacitanceUf } }),
      createComponent('r1', 'resistor', { params: { resistanceOhms: 330 } }),
      createComponent('led1', 'led', { params: { forwardVoltageV: 2.0, maxCurrentMa: 25 } })
    ],
    wires: [
      { id: 'w1', from: 'bat1:pos', to: 'sw1:in' },
      { id: 'w2', from: 'sw1:out', to: 'c1:pos' },
      { id: 'w3', from: 'c1:neg', to: 'r1:a' },
      { id: 'w4', from: 'r1:b', to: 'led1:anode' },
      { id: 'w5', from: 'led1:cathode', to: 'bat1:neg' }
    ]
  }),
  checkTask: (p, sim) => p.capacitanceUf >= 1500 && p.switchClosed && sim.valid,
  tabs: {
    overviewKey: 'lessons.capacitor.analogy',
    partsKey: 'lessons.capacitor.parts',
    circuitKey: 'lessons.capacitor.circuit',
    mathsKey: 'lessons.capacitor.maths',
    partsIds: ['battery-9v', 'switch-spst', 'capacitor-elec', 'led-5mm'],
    mathsFormula: 'τ = R × C  |  E = ½ C V²'
  },
  taskKey: 'lessons.capacitor.task',
  recapKey: 'lessons.capacitor.recap',
  nextSlug: 'voltage-dividers'
};
