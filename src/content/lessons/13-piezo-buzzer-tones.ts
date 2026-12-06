import { createComponent } from '../../sim/components.ts';
import type { LessonData } from './types.ts';

// Chapter 4 — Lesson 13: Making Sound with a Piezo Buzzer
export const lesson13PiezoBuzzer: LessonData = {
  id: 'lesson-13',
  slug: 'piezo-buzzer-tones',
  order: 13,
  chapter: 'ch4',
  sceneId: 'ch4-piezo-buzzer',
  titleKey: 'lessons.piezoBuzzer.title',
  hookKey: 'lessons.piezoBuzzer.hook',
  analogyKey: 'lessons.piezoBuzzer.analogy',
  controls: [
    { kind: 'toggle', param: 'switchClosed', labelKey: 'controls.mainSwitch', defaultValue: false },
    { kind: 'slider', param: 'voltageV', labelKey: 'controls.supplyVoltage', min: 3.0, max: 9.0, step: 0.5, unit: 'V', defaultValue: 6.0 }
  ],
  buildNetlist: (p) => ({
    components: [
      createComponent('bat1', 'battery', { params: { voltageV: p.voltageV } }),
      createComponent('sw1', 'switch', { params: { closed: p.switchClosed } }),
      createComponent('bz1', 'buzzer', { label: 'Piezo Acoustic Buzzer', params: { resistanceOhms: 300 } })
    ],
    wires: [
      { id: 'w1', from: 'bat1:pos', to: 'sw1:in' },
      { id: 'w2', from: 'sw1:out', to: 'bz1:pos' },
      { id: 'w3', from: 'bz1:neg', to: 'bat1:neg' }
    ]
  }),
  checkTask: (p, sim) => p.switchClosed && p.voltageV >= 5.0 && sim.valid && sim.totalCurrentMa >= 12,
  tabs: {
    overviewKey: 'lessons.piezoBuzzer.analogy',
    partsKey: 'lessons.piezoBuzzer.parts',
    circuitKey: 'lessons.piezoBuzzer.circuit',
    mathsKey: 'lessons.piezoBuzzer.maths',
    partsIds: ['battery-9v', 'switch-spst', 'piezo-buzzer'],
    mathsFormula: 'Pitch (Hz) = Pulses per Second  |  Higher V = Louder Tone'
  },
  taskKey: 'lessons.piezoBuzzer.task',
  recapKey: 'lessons.piezoBuzzer.recap',
  nextSlug: 'motor-overload-fuse'
};
