import { createComponent } from '../../sim/components.ts';
import type { LessonData } from './types.ts';

// Chapter 4 — Lesson 15: Dark-Activated Automatic Night-Light
export const lesson15NightLight: LessonData = {
  id: 'lesson-15',
  slug: 'dark-activated-nightlight',
  order: 15,
  chapter: 'ch4',
  sceneId: 'ch4-night-light',
  titleKey: 'lessons.nightLight.title',
  hookKey: 'lessons.nightLight.hook',
  analogyKey: 'lessons.nightLight.analogy',
  controls: [
    { kind: 'slider', param: 'lightPct', labelKey: 'controls.ambientLight', min: 0, max: 100, step: 5, unit: '%', defaultValue: 80 }
  ],
  buildNetlist: (p) => {
    // Inverted dark-sensor transistor stage: darker ambient -> lower effective series resistance -> LED turns ON!
    const darkOn = p.lightPct <= 35;
    const effOhms = darkOn ? 330 : 22000;
    return {
      components: [
        createComponent('bat1', 'battery', { params: { voltageV: 9.0 } }),
        createComponent('r1', 'resistor', { label: 'Dark-Sense Transistor Stage', params: { resistanceOhms: effOhms } }),
        createComponent('led1', 'led', { label: 'Warm Night-Light LED', params: { forwardVoltageV: 2.0, maxCurrentMa: 25 } })
      ],
      wires: [
        { id: 'w1', from: 'bat1:pos', to: 'r1:a' },
        { id: 'w2', from: 'r1:b', to: 'led1:anode' },
        { id: 'w3', from: 'led1:cathode', to: 'bat1:neg' }
      ]
    };
  },
  checkTask: (p, sim) => p.lightPct <= 25 && sim.valid && sim.totalCurrentMa >= 15,
  tabs: {
    overviewKey: 'lessons.nightLight.analogy',
    partsKey: 'lessons.nightLight.parts',
    circuitKey: 'lessons.nightLight.circuit',
    mathsKey: 'lessons.nightLight.maths',
    partsIds: ['battery-9v', 'ldr-sensor', 'transistor-npn', 'led-5mm'],
    mathsFormula: 'Darkness → R_LDR ↑ → V_base ↑ → Transistor ON → Night-Light ON'
  },
  taskKey: 'lessons.nightLight.task',
  recapKey: 'lessons.nightLight.recap',
  nextSlug: 'ultrasonic-distance-alert'
};
