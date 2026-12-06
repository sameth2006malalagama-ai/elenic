import { describe, it, expect } from 'vitest';
import { evaluateSeriesLoop, evaluateVoltageDivider } from './circuit.ts';

describe('Pure TypeScript Circuit Simulator (src/sim)', () => {
  it('returns zero current when the switch is open', () => {
    const res = evaluateSeriesLoop({
      voltageV: 9,
      resistanceOhms: 330,
      ledForwardV: 2,
      switchClosed: false
    });
    expect(res.currentMa).toBe(0);
    expect(res.powerMw).toBe(0);
    expect(res.ledBrightness).toBe(0);
    expect(res.overloaded).toBe(false);
  });

  it('computes Ohm’s law accurately for a protected 9V LED circuit', () => {
    const res = evaluateSeriesLoop({
      voltageV: 9,
      resistanceOhms: 350,
      ledForwardV: 2,
      switchClosed: true
    });
    expect(res.currentMa).toBe(20);
    expect(res.ledBrightness).toBe(1);
    expect(res.overloaded).toBe(false);
  });

  it('flags LED overload when current exceeds 30 mA', () => {
    const res = evaluateSeriesLoop({
      voltageV: 9,
      resistanceOhms: 100,
      ledForwardV: 2,
      switchClosed: true
    });
    expect(res.currentMa).toBe(70);
    expect(res.overloaded).toBe(true);
  });

  it('computes a balanced voltage divider accurately', () => {
    expect(evaluateVoltageDivider({ vinV: 9, r1Ohms: 1000, r2Ohms: 1000 })).toBe(4.5);
    expect(evaluateVoltageDivider({ vinV: 5, r1Ohms: 1000, r2Ohms: 2000 })).toBeCloseTo(3.333, 2);
  });
});
