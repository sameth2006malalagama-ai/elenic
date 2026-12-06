import { createComponent } from '../../sim/components.ts';
import type { LessonData } from './types.ts';

export const lesson01WhatIsVoltage: LessonData = {
  id: 'lesson-01',
  slug: 'what-is-voltage',
  order: 1,
  chapter: 'ch1',
  sceneId: 'ch1-voltage',
  titleKey: 'lessons.whatIsVoltage.title',
  hookKey: 'lessons.whatIsVoltage.hook',
  analogyKey: 'lessons.whatIsVoltage.analogy',
  controls: [
    {
      kind: 'slider',
      param: 'voltageV',
      labelKey: 'controls.batteryVoltage',
      min: 1.5,
      max: 12,
      step: 0.5,
      unit: 'V',
      defaultValue: 4.5
    },
    {
      kind: 'toggle',
      param: 'switchClosed',
      labelKey: 'controls.mainSwitch',
      defaultValue: true
    }
  ],
  buildNetlist: (p) => ({
    components: [
      createComponent('bat1', 'battery', { params: { voltageV: p.voltageV } }),
      createComponent('sw1', 'switch', { params: { closed: p.switchClosed } }),
      createComponent('r1', 'resistor', { params: { resistanceOhms: 470 } }),
      createComponent('led1', 'led', { params: { forwardVoltageV: 2.0, maxCurrentMa: 25 } })
    ],
    wires: [
      { id: 'w1', from: 'bat1:pos', to: 'sw1:in' },
      { id: 'w2', from: 'sw1:out', to: 'r1:a' },
      { id: 'w3', from: 'r1:b', to: 'led1:anode' },
      { id: 'w4', from: 'led1:cathode', to: 'bat1:neg' }
    ]
  }),
  checkTask: (p, sim) => p.switchClosed && p.voltageV >= 9.0 && sim.valid && sim.totalCurrentMa >= 14,
  tabs: {
    overviewKey: 'lessons.whatIsVoltage.analogy',
    partsKey: 'lessons.whatIsVoltage.parts',
    circuitKey: 'lessons.whatIsVoltage.circuit',
    mathsKey: 'lessons.whatIsVoltage.maths',
    partsIds: ['battery-9v', 'switch-spst', 'resistor-470', 'led-5mm'],
    mathsFormula: 'V = I × R  |  P = V × I'
  },
  taskKey: 'lessons.whatIsVoltage.task',
  recapKey: 'lessons.whatIsVoltage.recap',
  nextSlug: 'current-flow'
};
