import { createComponent } from '../../sim/components.ts';
import type { LessonData } from './types.ts';

// Chapter 3 — Lesson 9 (Chapter 3 Capstone): PWM & Timers
export const lesson09PwmTimers: LessonData = {
  id: 'lesson-09',
  slug: 'pwm-and-timers',
  order: 9,
  chapter: 'ch3',
  sceneId: 'ch3-pwm-timer',
  titleKey: 'lessons.pwmTimers.title',
  hookKey: 'lessons.pwmTimers.hook',
  analogyKey: 'lessons.pwmTimers.analogy',
  controls: [
    { kind: 'slider', param: 'dutyCyclePct', labelKey: 'controls.dutyCycle', min: 10, max: 100, step: 5, unit: '%', defaultValue: 35 }
  ],
  buildNetlist: (p) => ({
    components: [
      createComponent('bat1', 'battery', { params: { voltageV: Number((9.0 * (p.dutyCyclePct / 100)).toFixed(2)) } }),
      createComponent('r1', 'resistor', { params: { resistanceOhms: 330 } }),
      createComponent('led1', 'led', { params: { forwardVoltageV: 2.0, maxCurrentMa: 25 } })
    ],
    wires: [
      { id: 'w1', from: 'bat1:pos', to: 'r1:a' },
      { id: 'w2', from: 'r1:b', to: 'led1:anode' },
      { id: 'w3', from: 'led1:cathode', to: 'bat1:neg' }
    ]
  }),
  checkTask: (p, sim) => p.dutyCyclePct >= 75 && sim.valid && sim.totalCurrentMa >= 12,
  tabs: {
    overviewKey: 'lessons.pwmTimers.analogy',
    partsKey: 'lessons.pwmTimers.parts',
    circuitKey: 'lessons.pwmTimers.circuit',
    mathsKey: 'lessons.pwmTimers.maths',
    partsIds: ['battery-9v', 'resistor-axial', 'led-5mm'],
    mathsFormula: 'Vavg = Vsupply × (Duty% / 100)'
  },
  taskKey: 'lessons.pwmTimers.task',
  recapKey: 'lessons.pwmTimers.recap',
  nextSlug: 'ldr-light-sensor'
};
