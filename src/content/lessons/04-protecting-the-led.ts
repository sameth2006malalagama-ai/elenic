import { createComponent } from '../../sim/components.ts';
import type { LessonData } from './types.ts';

// Chapter 2 — Lesson 4: "Make It Go Wrong" lesson (LED burnout without enough series resistance)
export const lesson04ProtectingLed: LessonData = {
  id: 'lesson-04',
  slug: 'protecting-the-led',
  order: 4,
  chapter: 'ch2',
  sceneId: 'ch2-led-protect',
  titleKey: 'lessons.protectingLed.title',
  hookKey: 'lessons.protectingLed.hook',
  analogyKey: 'lessons.protectingLed.analogy',
  controls: [
    { kind: 'slider', param: 'voltageV', labelKey: 'controls.supplyVoltage', min: 3, max: 12, step: 0.5, unit: 'V', defaultValue: 9.0 },
    { kind: 'slider', param: 'resistanceOhms', labelKey: 'controls.seriesResistor', min: 40, max: 800, step: 10, unit: 'Ω', defaultValue: 350 }
  ],
  buildNetlist: (p) => ({
    components: [
      createComponent('bat1', 'battery', { params: { voltageV: p.voltageV } }),
      createComponent('r1', 'resistor', { params: { resistanceOhms: p.resistanceOhms } }),
      createComponent('led1', 'led', { params: { forwardVoltageV: 2.0, maxCurrentMa: 25 } })
    ],
    wires: [
      { id: 'w1', from: 'bat1:pos', to: 'r1:a' },
      { id: 'w2', from: 'r1:b', to: 'led1:anode' },
      { id: 'w3', from: 'led1:cathode', to: 'bat1:neg' }
    ]
  }),
  checkTask: (p, sim) =>
    p.triggeredFault && sim.valid && sim.faults.length === 0 && sim.totalCurrentMa >= 17 && sim.totalCurrentMa <= 22,
  tabs: {
    overviewKey: 'lessons.protectingLed.analogy',
    partsKey: 'lessons.protectingLed.parts',
    circuitKey: 'lessons.protectingLed.circuit',
    mathsKey: 'lessons.protectingLed.maths',
    partsIds: ['battery-9v', 'resistor-axial', 'led-5mm'],
    mathsFormula: 'R = (Vs − Vf) / I'
  },
  wrongMomentKey: 'lessons.protectingLed.wrongMoment',
  taskKey: 'lessons.protectingLed.task',
  recapKey: 'lessons.protectingLed.recap',
  nextSlug: 'capacitor-water-tower'
};
