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

describe('Chapters 1–4 Lessons (1–17) Registry, Auto-Checks & Fault Moments', () => {
  it('loads all 17 lessons across Chapters 1–4 in strict order', () => {
    expect(LESSONS).toHaveLength(17);
    expect(getLessonsByChapter('ch1')).toHaveLength(3);
    expect(getLessonsByChapter('ch2')).toHaveLength(3);
    expect(getLessonsByChapter('ch3')).toHaveLength(3);
    expect(getLessonsByChapter('ch4')).toHaveLength(8);
    expect(LESSONS[0].nextSlug).toBe('current-flow');
    expect(LESSONS[2].nextSlug).toBe('protecting-the-led');
    expect(LESSONS[5].nextSlug).toBe('transistor-switch');
    expect(LESSONS[8].nextSlug).toBe('ldr-light-sensor');
    expect(LESSONS[16].nextSlug).toBeNull();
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

  it('Chapter 4 Lessons 10–17 auto-check accurately (including Lesson 14 fuse-blow fault & Lesson 17 capstone)', () => {
    const l10 = getLessonBySlug('ldr-light-sensor')!;
    const p10 = makeParams({ lightPct: 85 });
    expect(l10.checkTask(p10, stepSimulation(l10.buildNetlist(p10), createSimulationState()))).toBe(true);

    const l11 = getLessonBySlug('dc-motor-speed')!;
    const p11 = makeParams({ voltageV: 8.5, switchClosed: true });
    expect(l11.checkTask(p11, stepSimulation(l11.buildNetlist(p11), createSimulationState()))).toBe(true);

    const l12 = getLessonBySlug('motor-polarity-reverse')!;
    const p12 = makeParams({ reversePolarity: true, voltageV: 6.5 });
    expect(l12.checkTask(p12, stepSimulation(l12.buildNetlist(p12), createSimulationState()))).toBe(true);

    const l13 = getLessonBySlug('piezo-buzzer-tones')!;
    const p13 = makeParams({ switchClosed: true, voltageV: 6.0 });
    expect(l13.checkTask(p13, stepSimulation(l13.buildNetlist(p13), createSimulationState()))).toBe(true);

    const l14 = getLessonBySlug('motor-overload-fuse')!;
    const p14Bad = makeParams({ resistanceOhms: 80 });
    const sim14Bad = stepSimulation(l14.buildNetlist(p14Bad), createSimulationState());
    expect(sim14Bad.components['f1'].visualEffect).toBe('fuse_blow');
    const p14Safe = makeParams({ resistanceOhms: 280, triggeredFault: true });
    expect(l14.checkTask(p14Safe, stepSimulation(l14.buildNetlist(p14Safe), createSimulationState()))).toBe(true);

    const l15 = getLessonBySlug('dark-activated-nightlight')!;
    const p15 = makeParams({ lightPct: 15 });
    expect(l15.checkTask(p15, stepSimulation(l15.buildNetlist(p15), createSimulationState()))).toBe(true);

    const l16 = getLessonBySlug('ultrasonic-distance-alert')!;
    const p16 = makeParams({ distanceCm: 20 });
    expect(l16.checkTask(p16, stepSimulation(l16.buildNetlist(p16), createSimulationState()))).toBe(true);

    const l17 = getLessonBySlug('smart-sensor-gate')!;
    const p17 = makeParams({ switchClosed: true, servoAngle: 110 });
    expect(l17.checkTask(p17, stepSimulation(l17.buildNetlist(p17), createSimulationState()))).toBe(true);
  });

  it('Transistor lesson: Base Trigger changes collector current, LED brightness, and HUD numbers across cutoff -> active -> saturation', () => {
    const l7 = getLessonBySlug('transistor-switch')!;
    const run = (baseDrivePct: number, resistanceOhms = 360) => {
      const p = makeParams({ baseDrivePct, resistanceOhms });
      return stepSimulation(l7.buildNetlist(p), createSimulationState());
    };

    const cutoff = run(10);
    const lowActive = run(35);
    const midActive = run(55);
    const saturated = run(80);

    // Cutoff -> 0 mA, LED dark, 0 mW HUD power
    expect(cutoff.totalCurrentMa).toBe(0);
    expect(cutoff.components['led1'].intensity).toBe(0);
    expect(cutoff.totalPowerMw).toBe(0);

    // Monotonic rise in collector current, LED brightness, and HUD power as Base Trigger increases
    expect(lowActive.totalCurrentMa).toBeGreaterThan(0);
    expect(midActive.totalCurrentMa).toBeGreaterThan(lowActive.totalCurrentMa);
    expect(saturated.totalCurrentMa).toBeGreaterThan(midActive.totalCurrentMa);

    expect(lowActive.components['led1'].intensity).toBeGreaterThan(0);
    expect(midActive.components['led1'].intensity).toBeGreaterThan(lowActive.components['led1'].intensity);
    expect(saturated.components['led1'].intensity).toBeGreaterThan(midActive.components['led1'].intensity);

    expect(midActive.totalPowerMw).toBeGreaterThan(lowActive.totalPowerMw);
    expect(saturated.totalPowerMw).toBeGreaterThan(midActive.totalPowerMw);
    expect(saturated.supplyVoltageV).toBeCloseTo(9.0, 1);
  });

  it('Transistor lesson: Collector Load slider scales collector current, LED brightness, and HUD power inversely', () => {
    const l7 = getLessonBySlug('transistor-switch')!;
    const run = (resistanceOhms: number) => {
      const p = makeParams({ baseDrivePct: 80, resistanceOhms });
      return stepSimulation(l7.buildNetlist(p), createSimulationState());
    };

    const highLoad = run(600);
    const midLoad = run(360);
    const lowLoad = run(240);

    expect(midLoad.totalCurrentMa).toBeGreaterThan(highLoad.totalCurrentMa);
    expect(lowLoad.totalCurrentMa).toBeGreaterThan(midLoad.totalCurrentMa);

    expect(midLoad.components['led1'].intensity).toBeGreaterThan(highLoad.components['led1'].intensity);
    expect(lowLoad.components['led1'].intensity).toBeGreaterThanOrEqual(midLoad.components['led1'].intensity);

    expect(midLoad.totalPowerMw).toBeGreaterThan(highLoad.totalPowerMw);
    expect(lowLoad.totalPowerMw).toBeGreaterThan(midLoad.totalPowerMw);
  });

  it('Transistor lesson: Overload test shows visible fault state (smoke + heat) and clear fault message', () => {
    const l7 = getLessonBySlug('transistor-switch')!;
    const pOverload = makeParams({ baseDrivePct: 80, resistanceOhms: 80 });
    const simOverload = stepSimulation(l7.buildNetlist(pOverload), createSimulationState());

    expect(simOverload.faults.length).toBeGreaterThan(0);
    expect(simOverload.components['led1'].visualEffect).toBe('smoke');
    expect(simOverload.components['r1'].visualEffect).toBe('heat_glow');
    expect(simOverload.faults[0].message.length).toBeGreaterThan(15);
    expect(simOverload.faults[0].message).toMatch(/current|over|LED|mA|resistor/i);

    // Recovering to a safe Collector Load resistor clears faults and completes the task
    const pSafe = makeParams({ baseDrivePct: 80, resistanceOhms: 360, triggeredFault: true });
    const simSafe = stepSimulation(l7.buildNetlist(pSafe), createSimulationState());
    expect(simSafe.faults).toHaveLength(0);
    expect(simSafe.components['led1'].visualEffect).toBe('none');
    expect(l7.checkTask(pSafe, simSafe)).toBe(true);
  });
});
