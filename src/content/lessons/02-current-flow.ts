import { createComponent } from '../../sim/components.ts';
import type { LessonData } from './types.ts';

export const lesson02CurrentFlow: LessonData = {
  id: 'lesson-02',
  slug: 'current-flow',
  order: 2,
  chapter: 'ch1',
  sceneId: 'ch1-current-loop',
  titleKey: 'lessons.currentFlow.title',
  hookKey: 'lessons.currentFlow.hook',
  analogyKey: 'lessons.currentFlow.analogy',
  controls: [
    {
      kind: 'toggle',
      param: 'switchClosed',
      labelKey: 'controls.knifeSwitch',
      defaultValue: false
    },
    {
      kind: 'slider',
      param: 'voltageV',
      labelKey: 'controls.supplyVoltage',
      min: 3,
      max: 9,
      step: 0.5,
      unit: 'V',
      defaultValue: 7.5
    }
  ],
  buildNetlist: (p) => ({
    components: [
      createComponent('bat1', 'battery', { params: { voltageV: p.voltageV } }),
      createComponent('sw1', 'switch', { params: { closed: p.switchClosed } }),
      createComponent('r1', 'resistor', { params: { resistanceOhms: 330 } }),
      createComponent('led1', 'led', { params: { forwardVoltageV: 2.0, maxCurrentMa: 25 } })
    ],
    wires: [
      { id: 'w1', from: 'bat1:pos', to: 'sw1:in' },
      { id: 'w2', from: 'sw1:out', to: 'r1:a' },
      { id: 'w3', from: 'r1:b', to: 'led1:anode' },
      { id: 'w4', from: 'led1:cathode', to: 'bat1:neg' }
    ]
  }),
  checkTask: (p, sim) => p.switchClosed && sim.valid && sim.totalCurrentMa >= 15,
  tabs: {
    overviewKey: 'lessons.currentFlow.analogy',
    partsKey: 'lessons.currentFlow.parts',
    circuitKey: 'lessons.currentFlow.circuit',
    mathsKey: 'lessons.currentFlow.maths',
    partsIds: ['battery-9v', 'switch-spst', 'resistor-330', 'led-5mm'],
    mathsFormula: 'I = Q / t  |  1 A = 1,000 mA'
  },
  taskKey: 'lessons.currentFlow.task',
  recapKey: 'lessons.currentFlow.recap',
  nextSlug: 'ohm-sweet-ohm'
};
