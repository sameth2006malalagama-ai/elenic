import { createComponent } from '../../sim/components.ts';
import type { LessonData } from './types.ts';

// Chapter 3 — Lesson 7 ("Make It Go Wrong" lesson): NPN Transistor Switch & Base Overdrive
export const lesson07TransistorSwitch: LessonData = {
  id: 'lesson-07',
  slug: 'transistor-switch',
  order: 7,
  chapter: 'ch3',
  sceneId: 'ch3-transistor',
  titleKey: 'lessons.transistorSwitch.title',
  hookKey: 'lessons.transistorSwitch.hook',
  analogyKey: 'lessons.transistorSwitch.analogy',
  controls: [
    { kind: 'slider', param: 'baseDrivePct', labelKey: 'controls.baseDrive', min: 0, max: 100, step: 5, unit: '%', defaultValue: 30 },
    { kind: 'slider', param: 'resistanceOhms', labelKey: 'controls.collectorResistor', min: 60, max: 600, step: 20, unit: 'Ω', defaultValue: 360 }
  ],
  buildNetlist: (p) => ({
    components: [
      createComponent('bat1', 'battery', { params: { voltageV: 9.0 } }),
      createComponent('sw1', 'switch', { params: { closed: p.baseDrivePct >= 45 } }),
      createComponent('r1', 'resistor', { params: { resistanceOhms: p.resistanceOhms } }),
      createComponent('led1', 'led', { params: { forwardVoltageV: 2.0, maxCurrentMa: 25 } })
    ],
    wires: [
      { id: 'w1', from: 'bat1:pos', to: 'sw1:in' },
      { id: 'w2', from: 'sw1:out', to: 'r1:a' },
      { id: 'w3', from: 'r1:b', to: 'led1:anode' },
      { id: 'w4', from: 'led1:cathode', to: 'bat1:neg' }
    ]
  }),
  checkTask: (p, sim) =>
    p.triggeredFault && p.baseDrivePct >= 75 && sim.valid && sim.faults.length === 0 && sim.totalCurrentMa >= 15,
  tabs: {
    overviewKey: 'lessons.transistorSwitch.analogy',
    partsKey: 'lessons.transistorSwitch.parts',
    circuitKey: 'lessons.transistorSwitch.circuit',
    mathsKey: 'lessons.transistorSwitch.maths',
    partsIds: ['battery-9v', 'transistor-npn', 'resistor-axial', 'led-5mm'],
    mathsFormula: 'Ic = β × Ib  (Vbe ≥ 0.7V to switch ON)'
  },
  wrongMomentKey: 'lessons.transistorSwitch.wrongMoment',
  taskKey: 'lessons.transistorSwitch.task',
  recapKey: 'lessons.transistorSwitch.recap',
  nextSlug: 'logic-gates-101'
};
