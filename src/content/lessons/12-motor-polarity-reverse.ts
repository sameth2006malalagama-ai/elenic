import { createComponent } from '../../sim/components.ts';
import type { LessonData } from './types.ts';

// Chapter 4 — Lesson 12: Reversing Motor Direction (Polarity)
export const lesson12MotorReverse: LessonData = {
  id: 'lesson-12',
  slug: 'motor-polarity-reverse',
  order: 12,
  chapter: 'ch4',
  sceneId: 'ch4-motor-reverse',
  titleKey: 'lessons.motorReverse.title',
  hookKey: 'lessons.motorReverse.hook',
  analogyKey: 'lessons.motorReverse.analogy',
  controls: [
    { kind: 'toggle', param: 'reversePolarity', labelKey: 'controls.reversePolarity', defaultValue: false },
    { kind: 'slider', param: 'voltageV', labelKey: 'controls.supplyVoltage', min: 3.0, max: 9.0, step: 0.5, unit: 'V', defaultValue: 6.0 }
  ],
  buildNetlist: (p) => ({
    components: [
      createComponent('bat1', 'battery', { params: { voltageV: p.voltageV } }),
      createComponent('m1', 'motor', { label: 'Reversible DC Motor', params: { resistanceOhms: 120 } })
    ],
    wires: p.reversePolarity
      ? [
          { id: 'w1', from: 'bat1:pos', to: 'm1:neg' },
          { id: 'w2', from: 'm1:pos', to: 'bat1:neg' }
        ]
      : [
          { id: 'w1', from: 'bat1:pos', to: 'm1:pos' },
          { id: 'w2', from: 'm1:neg', to: 'bat1:neg' }
        ]
  }),
  checkTask: (p, sim) => p.reversePolarity && p.voltageV >= 5.0 && sim.valid && sim.totalCurrentMa >= 20,
  tabs: {
    overviewKey: 'lessons.motorReverse.analogy',
    partsKey: 'lessons.motorReverse.parts',
    circuitKey: 'lessons.motorReverse.circuit',
    mathsKey: 'lessons.motorReverse.maths',
    partsIds: ['battery-9v', 'dc-motor'],
    mathsFormula: '+ → M(+) : Clockwise  |  + → M(−) : Counter-Clockwise'
  },
  taskKey: 'lessons.motorReverse.task',
  recapKey: 'lessons.motorReverse.recap',
  nextSlug: 'piezo-buzzer-tones'
};
