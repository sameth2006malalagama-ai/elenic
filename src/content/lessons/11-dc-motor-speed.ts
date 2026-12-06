import { createComponent } from '../../sim/components.ts';
import type { LessonData } from './types.ts';

// Chapter 4 — Lesson 11: Spinning a DC Motor
export const lesson11DcMotor: LessonData = {
  id: 'lesson-11',
  slug: 'dc-motor-speed',
  order: 11,
  chapter: 'ch4',
  sceneId: 'ch4-dc-motor',
  titleKey: 'lessons.dcMotor.title',
  hookKey: 'lessons.dcMotor.hook',
  analogyKey: 'lessons.dcMotor.analogy',
  controls: [
    { kind: 'slider', param: 'voltageV', labelKey: 'controls.supplyVoltage', min: 1.5, max: 9.0, step: 0.5, unit: 'V', defaultValue: 3.0 },
    { kind: 'toggle', param: 'switchClosed', labelKey: 'controls.mainSwitch', defaultValue: true }
  ],
  buildNetlist: (p) => ({
    components: [
      createComponent('bat1', 'battery', { params: { voltageV: p.voltageV } }),
      createComponent('sw1', 'switch', { params: { closed: p.switchClosed } }),
      createComponent('m1', 'motor', { label: 'DC Hobby Motor', params: { resistanceOhms: 120 } })
    ],
    wires: [
      { id: 'w1', from: 'bat1:pos', to: 'sw1:in' },
      { id: 'w2', from: 'sw1:out', to: 'm1:pos' },
      { id: 'w3', from: 'm1:neg', to: 'bat1:neg' }
    ]
  }),
  checkTask: (p, sim) => p.switchClosed && p.voltageV >= 7.5 && sim.valid && (sim.components['m1']?.motorRpm ?? 0) >= 1400,
  tabs: {
    overviewKey: 'lessons.dcMotor.analogy',
    partsKey: 'lessons.dcMotor.parts',
    circuitKey: 'lessons.dcMotor.circuit',
    mathsKey: 'lessons.dcMotor.maths',
    partsIds: ['battery-9v', 'switch-spst', 'dc-motor'],
    mathsFormula: 'Motor Speed (RPM) ∝ Supply Voltage (V)'
  },
  taskKey: 'lessons.dcMotor.task',
  recapKey: 'lessons.dcMotor.recap',
  nextSlug: 'motor-polarity-reverse'
};
