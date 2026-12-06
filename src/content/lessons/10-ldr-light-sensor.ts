import { createComponent } from '../../sim/components.ts';
import type { LessonData } from './types.ts';

// Chapter 4 — Lesson 10: Light-Sensing Photoresistor (LDR)
export const lesson10LdrLight: LessonData = {
  id: 'lesson-10',
  slug: 'ldr-light-sensor',
  order: 10,
  chapter: 'ch4',
  sceneId: 'ch4-ldr-light',
  titleKey: 'lessons.ldrLight.title',
  hookKey: 'lessons.ldrLight.hook',
  analogyKey: 'lessons.ldrLight.analogy',
  controls: [
    { kind: 'slider', param: 'lightPct', labelKey: 'controls.ambientLight', min: 0, max: 100, step: 5, unit: '%', defaultValue: 20 }
  ],
  buildNetlist: (p) => {
    const ldrOhms = Math.round(2600 - (p.lightPct / 100) * 2350); // 2600 Ω dark -> 250 Ω bright
    return {
      components: [
        createComponent('bat1', 'battery', { params: { voltageV: 9.0 } }),
        createComponent('r1', 'resistor', { label: 'LDR Photoresistor', params: { resistanceOhms: Math.max(250, ldrOhms) } }),
        createComponent('led1', 'led', { params: { forwardVoltageV: 2.0, maxCurrentMa: 30 } })
      ],
      wires: [
        { id: 'w1', from: 'bat1:pos', to: 'r1:a' },
        { id: 'w2', from: 'r1:b', to: 'led1:anode' },
        { id: 'w3', from: 'led1:cathode', to: 'bat1:neg' }
      ]
    };
  },
  checkTask: (p, sim) => p.lightPct >= 75 && sim.valid && sim.totalCurrentMa >= 8,
  tabs: {
    overviewKey: 'lessons.ldrLight.analogy',
    partsKey: 'lessons.ldrLight.parts',
    circuitKey: 'lessons.ldrLight.circuit',
    mathsKey: 'lessons.ldrLight.maths',
    partsIds: ['battery-9v', 'ldr-sensor', 'led-5mm'],
    mathsFormula: 'Bright Light ↓ R_LDR  →  ↑ Current (I = V / R)'
  },
  taskKey: 'lessons.ldrLight.task',
  recapKey: 'lessons.ldrLight.recap',
  nextSlug: 'dc-motor-speed'
};
