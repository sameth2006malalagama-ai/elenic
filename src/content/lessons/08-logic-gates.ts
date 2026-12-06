import { createComponent } from '../../sim/components.ts';
import type { LessonData } from './types.ts';

// Chapter 3 — Lesson 8: Switch Logic (Series AND Gate)
export const lesson08LogicGates: LessonData = {
  id: 'lesson-08',
  slug: 'logic-gates-101',
  order: 8,
  chapter: 'ch3',
  sceneId: 'ch3-logic-gates',
  titleKey: 'lessons.logicGates.title',
  hookKey: 'lessons.logicGates.hook',
  analogyKey: 'lessons.logicGates.analogy',
  controls: [
    { kind: 'toggle', param: 'switchClosed', labelKey: 'controls.switchA', defaultValue: true },
    { kind: 'toggle', param: 'switchBClosed', labelKey: 'controls.switchB', defaultValue: false }
  ],
  buildNetlist: (p) => ({
    components: [
      createComponent('bat1', 'battery', { params: { voltageV: 9.0 } }),
      createComponent('sw1', 'switch', { params: { closed: p.switchClosed } }),
      createComponent('sw2', 'switch', { params: { closed: p.switchBClosed } }),
      createComponent('r1', 'resistor', { params: { resistanceOhms: 360 } }),
      createComponent('led1', 'led', { params: { forwardVoltageV: 2.0, maxCurrentMa: 25 } })
    ],
    wires: [
      { id: 'w1', from: 'bat1:pos', to: 'sw1:in' },
      { id: 'w2', from: 'sw1:out', to: 'sw2:in' },
      { id: 'w3', from: 'sw2:out', to: 'r1:a' },
      { id: 'w4', from: 'r1:b', to: 'led1:anode' },
      { id: 'w5', from: 'led1:cathode', to: 'bat1:neg' }
    ]
  }),
  checkTask: (p, sim) => p.switchClosed && p.switchBClosed && sim.valid && sim.totalCurrentMa >= 15,
  tabs: {
    overviewKey: 'lessons.logicGates.analogy',
    partsKey: 'lessons.logicGates.parts',
    circuitKey: 'lessons.logicGates.circuit',
    mathsKey: 'lessons.logicGates.maths',
    partsIds: ['battery-9v', 'switch-spst', 'resistor-axial', 'led-5mm'],
    mathsFormula: 'AND: Y = A · B  |  OR: Y = A + B'
  },
  taskKey: 'lessons.logicGates.task',
  recapKey: 'lessons.logicGates.recap',
  nextSlug: 'pwm-and-timers'
};
