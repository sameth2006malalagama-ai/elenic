import { describe, it, expect } from 'vitest';
import { LESSONS, getLessonBySlug, getLessonsByChapter } from './index.ts';
import type { LessonParamsState } from './types.ts';
import { createSimulationState, stepSimulation } from '../../sim/index.ts';

function makeParams(overrides: Partial<LessonParamsState> = {}): LessonParamsState {
  return {
    voltageV: 9.0,
    resistanceOhms: 330,
    capacitanceUf: 600,
    wiperPct: 50,
    baseDrivePct: 50,
    dutyCyclePct: 50,
    lightPct: 70,
    servoAngle: 90,
    distanceCm: 45,
    switchClosed: true,
    switchBClosed: false,
    reversePolarity: false,
    triggeredFault: false,
    ...overrides
  };
}

describe('Chapters 1–3 Lessons (1–9) Registry, Auto-Checks & Fault Moments', () => {
  it('loads all 9 lessons across Chapters 1, 2, and 3 in strict order', () => {
    expect(LESSONS).toHaveLength(9);
    expect(getLessonsByChapter('ch1')).toHaveLength(3);
    expect(getLessonsByChapter('ch2')).toHaveLength(3);
    expect(getLessonsByChapter('ch3')).toHaveLength(3);
    expect(LESSONS[0].nextSlug).toBe('current-flow');
    expect(LESSONS[2].nextSlug).toBe('protecting-the-led');
    expect(LESSONS[5].nextSlug).toBe('transistor-switch');
    expect(LESSONS[8].nextSlug).toBeNull();
  });

  it('Chapter 1 Lessons 1–3 auto-check accurately (including Lesson 3 overload fault)', () => {
    const l1 = getLessonBySlug('what-is-voltage')!;
    const p1 = makeParams({ voltageV: 9.5, switchClosed: true });
    expect(l1.checkTask(p1, stepSimulation(l1.buildNetlist(p1), createSimulationState()))).toBe(true);

    const l2 = getLessonBySlug('current-flow')!;
    const p2Open = makeParams({ voltageV: 7.5, switchClosed: false });
    expect(l2.checkTask(p2Open, stepSimulation(l2.buildNetlist(p2Open), createSimulationState()))).toBe(false);
    const p2Closed = makeParams({ voltageV: 7.5, switchClosed: true });
    expect(l2.checkTask(p2Closed, stepSimulation(l2.buildNetlist(p2Closed), createSimulationState()))).toBe(true);

    const l3 = getLessonBySlug('ohm-sweet-ohm')!;
    const p3Fault = makeParams({ voltageV: 9.0, resistanceOhms: 80 });
    const sim3Fault = stepSimulation(l3.buildNetlist(p3Fault), createSimulationState());
    expect(sim3Fault.components['led1'].visualEffect).toBe('smoke');
    const p3Rescued = makeParams({ voltageV: 9.0, resistanceOhms: 360, triggeredFault: true });
    expect(l3.checkTask(p3Rescued, stepSimulation(l3.buildNetlist(p3Rescued), createSimulationState()))).toBe(true);
  });

  it('Chapter 2 Lessons 4–6 auto-check accurately (Lesson 4 fault, Lesson 5 cap, Lesson 6 capstone)', () => {
    const l4 = getLessonBySlug('protecting-the-led')!;
    const p4Bad = makeParams({ voltageV: 9.0, resistanceOhms: 80 });
    expect(stepSimulation(l4.buildNetlist(p4Bad), createSimulationState()).faults.length).toBeGreaterThan(0);
    const p4Safe = makeParams({ voltageV: 9.0, resistanceOhms: 350, triggeredFault: true });
    expect(l4.checkTask(p4Safe, stepSimulation(l4.buildNetlist(p4Safe), createSimulationState()))).toBe(true);

    const l5 = getLessonBySlug('capacitor-water-tower')!;
    const p5 = makeParams({ capacitanceUf: 1600, switchClosed: true });
    expect(l5.checkTask(p5, stepSimulation(l5.buildNetlist(p5), createSimulationState()))).toBe(true);

    const l6 = getLessonBySlug('voltage-dividers')!;
    const p6 = makeParams({ voltageV: 9.0, wiperPct: 60 });
    expect(l6.checkTask(p6, stepSimulation(l6.buildNetlist(p6), createSimulationState()))).toBe(true);
  });

  it('Chapter 3 Lessons 7–9 auto-check accurately (Lesson 7 fault, Lesson 8 AND gate, Lesson 9 PWM capstone)', () => {
    const l7 = getLessonBySlug('transistor-switch')!;
    const p7Bad = makeParams({ baseDrivePct: 80, resistanceOhms: 80 });
    expect(stepSimulation(l7.buildNetlist(p7Bad), createSimulationState()).faults.length).toBeGreaterThan(0);
    const p7Good = makeParams({ baseDrivePct: 80, resistanceOhms: 360, triggeredFault: true });
    expect(l7.checkTask(p7Good, stepSimulation(l7.buildNetlist(p7Good), createSimulationState()))).toBe(true);

    const l8 = getLessonBySlug('logic-gates-101')!;
    const p8Half = makeParams({ switchClosed: true, switchBClosed: false });
    expect(l8.checkTask(p8Half, stepSimulation(l8.buildNetlist(p8Half), createSimulationState()))).toBe(false);
    const p8Both = makeParams({ switchClosed: true, switchBClosed: true });
    expect(l8.checkTask(p8Both, stepSimulation(l8.buildNetlist(p8Both), createSimulationState()))).toBe(true);

    const l9 = getLessonBySlug('pwm-and-timers')!;
    const p9 = makeParams({ dutyCyclePct: 85 });
    expect(l9.checkTask(p9, stepSimulation(l9.buildNetlist(p9), createSimulationState()))).toBe(true);
  });
});
