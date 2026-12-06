// Rule 3: Pure TypeScript simulation engine (src/sim/) with ZERO Three.js or DOM imports.

export interface SimpleLoopInput {
  voltageV: number;
  resistanceOhms: number;
  ledForwardV?: number;
  switchClosed: boolean;
}

export interface SimpleLoopOutput {
  currentMa: number;
  powerMw: number;
  ledBrightness: number; // 0..1 normalized
  overloaded: boolean;
}

/**
 * Evaluates Ohm's Law for a DC series loop with optional LED forward drop.
 */
export function evaluateSeriesLoop(input: SimpleLoopInput): SimpleLoopOutput {
  const { voltageV, resistanceOhms, ledForwardV = 0, switchClosed } = input;
  if (!switchClosed || voltageV <= 0) {
    return { currentMa: 0, powerMw: 0, ledBrightness: 0, overloaded: false };
  }

  const effectiveV = Math.max(0, voltageV - ledForwardV);
  const safeResistance = Math.max(0.001, resistanceOhms);
  const currentAmps = effectiveV / safeResistance;
  const currentMa = currentAmps * 1000;
  const powerMw = voltageV * currentMa;
  const overloaded = ledForwardV > 0 && currentMa > 30;
  const ledBrightness = ledForwardV > 0 ? Math.min(1, currentMa / 20) : Math.min(1, currentMa / 30);

  return {
    currentMa: roundTo(currentMa, 2),
    powerMw: roundTo(powerMw, 2),
    ledBrightness: roundTo(ledBrightness, 3),
    overloaded
  };
}

export interface VoltageDividerInput {
  vinV: number;
  r1Ohms: number;
  r2Ohms: number;
}

export function evaluateVoltageDivider(input: VoltageDividerInput): number {
  const total = input.r1Ohms + input.r2Ohms;
  if (total <= 0) return 0;
  return roundTo(input.vinV * (input.r2Ohms / total), 3);
}

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}
