import { createComponent } from '../../sim/components.ts';
import type { LessonData } from './types.ts';

// Chapter 4 — Lesson 16: Distance Sensing & Proximity Alert
export const lesson16DistanceAlert: LessonData = {
  id: 'lesson-16',
  slug: 'ultrasonic-distance-alert',
  order: 16,
  chapter: 'ch4',
  sceneId: 'ch4-distance-alert',
  titleKey: 'lessons.distanceAlert.title',
  hookKey: 'lessons.distanceAlert.hook',
  analogyKey: 'lessons.distanceAlert.analogy',
  controls: [
    { kind: 'slider', param: 'distanceCm', labelKey: 'controls.obstacleDistance', min: 10, max: 100, step: 5, unit: 'cm', defaultValue: 75 }
  ],
  buildNetlist: (p) => {
    const alertOn = p.distanceCm <= 30;
    return {
      components: [
        createComponent('bat1', 'battery', { params: { voltageV: 9.0 } }),
        createComponent('sw1', 'switch', { label: 'Proximity Comparator', params: { closed: alertOn } }),
        createComponent('r1', 'resistor', { params: { resistanceOhms: 330 } }),
        createComponent('led1', 'led', { label: 'Alert LED', params: { forwardVoltageV: 2.0, maxCurrentMa: 25 } })
      ],
      wires: [
        { id: 'w1', from: 'bat1:pos', to: 'sw1:in' },
        { id: 'w2', from: 'sw1:out', to: 'r1:a' },
        { id: 'w3', from: 'r1:b', to: 'led1:anode' },
        { id: 'w4', from: 'led1:cathode', to: 'bat1:neg' }
      ]
    };
  },
  checkTask: (p, sim) => p.distanceCm <= 25 && sim.valid && sim.totalCurrentMa >= 15,
  tabs: {
    overviewKey: 'lessons.distanceAlert.analogy',
    partsKey: 'lessons.distanceAlert.parts',
    circuitKey: 'lessons.distanceAlert.circuit',
    mathsKey: 'lessons.distanceAlert.maths',
    partsIds: ['battery-9v', 'led-5mm', 'piezo-buzzer'],
    mathsFormula: 'Distance (cm) = (Echo Time µs × 0.0343) / 2'
  },
  taskKey: 'lessons.distanceAlert.task',
  recapKey: 'lessons.distanceAlert.recap',
  nextSlug: 'smart-sensor-gate'
};
