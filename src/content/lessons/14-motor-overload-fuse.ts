import { createComponent } from '../../sim/components.ts';
import type { LessonData } from './types.ts';

// Chapter 4 — Lesson 14 ("Make It Go Wrong"): Motor Stall & Safety Fuse
export const lesson14FuseProtection: LessonData = {
  id: 'lesson-14',
  slug: 'motor-overload-fuse',
  order: 14,
  chapter: 'ch4',
  sceneId: 'ch4-fuse-protection',
  titleKey: 'lessons.fuseProtection.title',
  hookKey: 'lessons.fuseProtection.hook',
  analogyKey: 'lessons.fuseProtection.analogy',
  controls: [
    { kind: 'slider', param: 'resistanceOhms', labelKey: 'controls.seriesResistor', min: 40, max: 360, step: 10, unit: 'Ω', defaultValue: 280 }
  ],
  buildNetlist: (p) => ({
    components: [
      createComponent('bat1', 'battery', { params: { voltageV: 9.0 } }),
      createComponent('f1', 'fuse', { label: '60 mA Glass Fuse', params: { fuseRatingMa: 60 } }),
      createComponent('r1', 'resistor', { params: { resistanceOhms: p.resistanceOhms } }),
      createComponent('m1', 'motor', { label: 'DC Motor Load', params: { resistanceOhms: 40 } })
    ],
    wires: [
      { id: 'w1', from: 'bat1:pos', to: 'f1:a' },
      { id: 'w2', from: 'f1:b', to: 'r1:a' },
      { id: 'w3', from: 'r1:b', to: 'm1:pos' },
      { id: 'w4', from: 'm1:neg', to: 'bat1:neg' }
    ]
  }),
  checkTask: (p, sim) => p.triggeredFault && p.resistanceOhms >= 260 && sim.valid && sim.faults.length === 0 && sim.totalCurrentMa >= 18,
  tabs: {
    overviewKey: 'lessons.fuseProtection.analogy',
    partsKey: 'lessons.fuseProtection.parts',
    circuitKey: 'lessons.fuseProtection.circuit',
    mathsKey: 'lessons.fuseProtection.maths',
    partsIds: ['battery-9v', 'fuse-glass', 'resistor-axial', 'dc-motor'],
    mathsFormula: 'I_trip = 60 mA  |  Safe R ≥ (9V / 0.06A) − R_motor'
  },
  wrongMomentKey: 'lessons.fuseProtection.wrongMoment',
  taskKey: 'lessons.fuseProtection.task',
  recapKey: 'lessons.fuseProtection.recap',
  nextSlug: 'dark-activated-nightlight'
};
