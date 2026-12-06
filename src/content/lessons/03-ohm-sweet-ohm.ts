import { createComponent } from '../../sim/components.ts';
import type { LessonData } from './types.ts';

export const lesson03OhmsLaw: LessonData = {
  id: 'lesson-03',
  slug: 'ohm-sweet-ohm',
  order: 3,
  chapter: 'ch1',
  sceneId: 'ch1-ohms-law',
  titleKey: 'lessons.ohmsLaw.title',
  hookKey: 'lessons.ohmsLaw.hook',
  analogyKey: 'lessons.ohmsLaw.analogy',
  controls: [
    {
      kind: 'slider',
      param: 'voltageV',
      labelKey: 'controls.batteryVoltage',
      min: 3,
      max: 12,
      step: 0.5,
      unit: 'V',
      defaultValue: 9.0
    },
    {
      kind: 'slider',
      param: 'resistanceOhms',
      labelKey: 'controls.seriesResistor',
      min: 50,
      max: 1000,
      step: 10,
      unit: 'Ω',
      defaultValue: 400
    }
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
  // Lesson 3 requires BOTH experiencing the "make it go wrong" overload moment AND then fixing it to a safe 15–22 mA!
  checkTask: (p, sim) =>
    p.triggeredFault && sim.valid && sim.faults.length === 0 && sim.totalCurrentMa >= 15 && sim.totalCurrentMa <= 22,
  tabs: {
    overviewKey: 'lessons.ohmsLaw.analogy',
    partsKey: 'lessons.ohmsLaw.parts',
    circuitKey: 'lessons.ohmsLaw.circuit',
    mathsKey: 'lessons.ohmsLaw.maths',
    partsIds: ['battery-9v', 'resistor-variable', 'led-5mm'],
    mathsFormula: 'I = (Vs − Vf) / R'
  },
  taskKey: 'lessons.ohmsLaw.task',
  wrongMomentKey: 'lessons.ohmsLaw.wrongMoment',
  recapKey: 'lessons.ohmsLaw.recap',
  nextSlug: 'protecting-the-led'
};
