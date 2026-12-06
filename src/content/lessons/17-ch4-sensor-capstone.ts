import { createComponent } from '../../sim/components.ts';
import type { LessonData } from './types.ts';

// Chapter 4 — Lesson 17 (Chapter 4 Capstone): Smart Servo Barrier Gate
export const lesson17SensorCapstone: LessonData = {
  id: 'lesson-17',
  slug: 'smart-sensor-gate',
  order: 17,
  chapter: 'ch4',
  sceneId: 'ch4-sensor-capstone',
  titleKey: 'lessons.sensorCapstone.title',
  hookKey: 'lessons.sensorCapstone.hook',
  analogyKey: 'lessons.sensorCapstone.analogy',
  controls: [
    { kind: 'toggle', param: 'switchClosed', labelKey: 'controls.gatePower', defaultValue: true },
    { kind: 'slider', param: 'servoAngle', labelKey: 'controls.servoAngle', min: 0, max: 180, step: 5, unit: '°', defaultValue: 20 }
  ],
  buildNetlist: (p) => {
    const gateOpen = p.switchClosed && p.servoAngle >= 90;
    return {
      components: [
        createComponent('bat1', 'battery', { params: { voltageV: 9.0 } }),
        createComponent('sw1', 'switch', { label: 'Gate Arm Switch', params: { closed: p.switchClosed } }),
        createComponent('r1', 'resistor', { params: { resistanceOhms: gateOpen ? 330 : 1200 } }),
        createComponent('led1', 'led', { label: 'Gate Status LED', params: { forwardVoltageV: 2.0, maxCurrentMa: 25 } })
      ],
      wires: [
        { id: 'w1', from: 'bat1:pos', to: 'sw1:in' },
        { id: 'w2', from: 'sw1:out', to: 'r1:a' },
        { id: 'w3', from: 'r1:b', to: 'led1:anode' },
        { id: 'w4', from: 'led1:cathode', to: 'bat1:neg' }
      ]
    };
  },
  checkTask: (p, sim) => p.switchClosed && p.servoAngle >= 90 && sim.valid && sim.totalCurrentMa >= 15,
  tabs: {
    overviewKey: 'lessons.sensorCapstone.analogy',
    partsKey: 'lessons.sensorCapstone.parts',
    circuitKey: 'lessons.sensorCapstone.circuit',
    mathsKey: 'lessons.sensorCapstone.maths',
    partsIds: ['battery-9v', 'switch-spst', 'led-5mm', 'piezo-buzzer'],
    mathsFormula: '1.0 ms pulse → 0°  |  1.5 ms → 90°  |  2.0 ms → 180°'
  },
  taskKey: 'lessons.sensorCapstone.task',
  recapKey: 'lessons.sensorCapstone.recap',
  nextSlug: null
};
