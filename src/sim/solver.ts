// Pure TypeScript Deterministic DC Circuit Solver & Fault Engine (ZERO Three.js or DOM imports)

import { computeLdrResistance } from './components.ts';
import { analyzeCircuitGraph, makePinRef } from './graph.ts';
import type {
  CircuitComponent,
  CircuitNetlist,
  ComponentFault,
  ComponentSimOutput,
  SimulationState,
  StepResult,
  ValidationIssue
} from './types.ts';

const BATTERY_INTERNAL_OHMS = 0.5;
const WIRE_RESISTANCE_OHMS = 0.2;

export function createSimulationState(): SimulationState {
  return {
    tick: 0,
    elapsedSec: 0,
    capacitorVoltages: {},
    blownFuses: {}
  };
}

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function getComponentEffectiveResistance(comp: CircuitComponent): number {
  switch (comp.type) {
    case 'resistor':
      return Math.max(0.1, comp.params.resistanceOhms ?? 330);
    case 'potentiometer': {
      const total = Math.max(10, comp.params.resistanceOhms ?? 1000);
      const ratio = Math.max(0.01, Math.min(1, comp.params.wiperRatio ?? 0.5));
      return total * ratio;
    }
    case 'ldr':
      return computeLdrResistance(comp.params.lightPct ?? 70);
    case 'motor':
      return Math.max(5, comp.params.resistanceOhms ?? 40);
    case 'buzzer':
      return Math.max(50, comp.params.resistanceOhms ?? 450);
    case 'fuse':
      return Math.max(0.1, comp.params.resistanceOhms ?? 0.5);
    case 'led':
      return 12; // Small dynamic forward resistance of a conducting LED diode
    case 'switch':
      return 0.05;
    case 'capacitor':
      return 1; // ESR
    case 'battery':
      return BATTERY_INTERNAL_OHMS;
  }
}

/**
 * Pure, deterministic single-step DC circuit solver.
 * Given the same (netlist, state, dtSec), it always returns the exact same StepResult and nextState.
 */
export function stepSimulation(
  netlist: CircuitNetlist,
  prevState: SimulationState,
  dtSec = 0.05
): StepResult {
  const safeDt = Math.max(0.001, Math.min(1.0, dtSec));
  const nextState: SimulationState = {
    tick: prevState.tick + 1,
    elapsedSec: roundTo(prevState.elapsedSec + safeDt, 4),
    capacitorVoltages: { ...prevState.capacitorVoltages },
    blownFuses: { ...prevState.blownFuses }
  };

  const analysis = analyzeCircuitGraph(netlist, prevState);
  const issues: ValidationIssue[] = [...analysis.issues];
  const faults: ComponentFault[] = [];
  const outputs: Record<string, ComponentSimOutput> = {};

  // Initialize every component output to idle
  for (const comp of netlist.components) {
    outputs[comp.id] = {
      id: comp.id,
      type: comp.type,
      currentMa: 0,
      voltageDropV: 0,
      powerMw: 0,
      active: false,
      intensity: 0,
      fuseBlown: comp.type === 'fuse' ? Boolean(prevState.blownFuses[comp.id]) : undefined,
      storedVoltageV: comp.type === 'capacitor' ? roundTo(prevState.capacitorVoltages[comp.id] ?? 0, 3) : undefined,
      visualEffect: comp.type === 'fuse' && prevState.blownFuses[comp.id] ? 'fuse_blow' : 'none'
    };
  }

  const battery = analysis.battery;
  const supplyVoltageV = battery ? Math.max(0, battery.params.voltageV ?? 9.0) : 0;

  // Report already-blown fuses as active faults so the 3D scene keeps showing the blown fuse
  for (const comp of netlist.components) {
    if (comp.type === 'fuse' && prevState.blownFuses[comp.id]) {
      faults.push({
        code: 'FUSE_BLOWN',
        componentId: comp.id,
        visualEffect: 'fuse_blow',
        message: `${comp.label} has blown to protect the circuit from excessive current. Replace or reset the fuse after fixing the fault.`
      });
    }
  }

  // Case 1: Short circuit detected across Battery (+) -> (-)
  if (battery && analysis.isShortCircuit) {
    const shortOhms = BATTERY_INTERNAL_OHMS + WIRE_RESISTANCE_OHMS;
    const shortCurrentMa = roundTo((supplyVoltageV / shortOhms) * 1000, 1);

    // Check if an intact fuse is in the short path — if so, the fuse blows and saves the battery!
    const fuseInShort = analysis.loopComponents.find((c) => c.type === 'fuse' && !prevState.blownFuses[c.id]);
    if (fuseInShort) {
      const rating = fuseInShort.params.fuseRatingMa ?? 50;
      if (shortCurrentMa > rating) {
        nextState.blownFuses[fuseInShort.id] = true;
        outputs[fuseInShort.id].fuseBlown = true;
        outputs[fuseInShort.id].visualEffect = 'fuse_blow';
        faults.push({
          code: 'FUSE_BLOWN',
          componentId: fuseInShort.id,
          visualEffect: 'fuse_blow',
          message: `${fuseInShort.label} blew at ${shortCurrentMa} mA (limit ${rating} mA) and broke the short circuit!`
        });
      }
    }

    outputs[battery.id].currentMa = shortCurrentMa;
    outputs[battery.id].powerMw = roundTo(supplyVoltageV * shortCurrentMa, 1);
    outputs[battery.id].visualEffect = 'smoke';
    faults.push({
      code: 'SHORT_CIRCUIT',
      componentId: battery.id,
      visualEffect: 'smoke',
      message: `Short circuit across ${battery.label}! Current surged to ${shortCurrentMa} mA — battery overheating!`
    });

    return {
      valid: false,
      issues,
      faults,
      totalCurrentMa: shortCurrentMa,
      totalPowerMw: roundTo(supplyVoltageV * shortCurrentMa, 1),
      supplyVoltageV,
      effectiveResistanceOhms: roundTo(shortOhms, 2),
      components: outputs,
      nextState
    };
  }

  // Case 2: Reversed LED polarity blocks current completely in a diode loop
  if (analysis.reversedLedIds.length > 0) {
    for (const ledId of analysis.reversedLedIds) {
      outputs[ledId].visualEffect = 'reverse_block';
      faults.push({
        code: 'WRONG_POLARITY',
        componentId: ledId,
        visualEffect: 'reverse_block',
        message: `${outputs[ledId].id} is connected in reverse polarity and blocks current flow.`
      });
    }
    return {
      valid: false,
      issues,
      faults,
      totalCurrentMa: 0,
      totalPowerMw: 0,
      supplyVoltageV,
      effectiveResistanceOhms: Infinity,
      components: outputs,
      nextState
    };
  }

  // Case 3: Open circuit or open switch / blown fuse blocking current
  if (!battery || analysis.loopPinPath.length === 0) {
    // Allow any charged capacitor to gently bleed down if disconnected
    for (const comp of netlist.components) {
      if (comp.type === 'capacitor') {
        const prevV = prevState.capacitorVoltages[comp.id] ?? 0;
        const decayed = prevV * Math.exp(-safeDt / 2.5);
        nextState.capacitorVoltages[comp.id] = roundTo(decayed < 0.01 ? 0 : decayed, 4);
        outputs[comp.id].storedVoltageV = roundTo(nextState.capacitorVoltages[comp.id], 3);
      }
    }

    const hasBlockingError = issues.some((i) => i.severity === 'error');
    return {
      valid: !hasBlockingError,
      issues,
      faults,
      totalCurrentMa: 0,
      totalPowerMw: 0,
      supplyVoltageV,
      effectiveResistanceOhms: Infinity,
      components: outputs,
      nextState
    };
  }

  // Case 4: Valid closed conducting loop — solve total forward drop, resistance, RC charging, and faults
  let totalForwardDropV = 0;
  let totalResistanceOhms = BATTERY_INTERNAL_OHMS + WIRE_RESISTANCE_OHMS;

  for (const comp of analysis.loopComponents) {
    if (comp.type === 'led') {
      totalForwardDropV += comp.params.forwardVoltageV ?? 2.0;
    }
    totalResistanceOhms += getComponentEffectiveResistance(comp);
  }

  // Handle series capacitor RC charging deterministically
  let capacitorBackEmfV = 0;
  const seriesCaps = analysis.loopComponents.filter((c) => c.type === 'capacitor');
  for (const cap of seriesCaps) {
    const prevV = prevState.capacitorVoltages[cap.id] ?? 0;
    const capFarads = Math.max(1e-6, (cap.params.capacitanceUf ?? 1000) * 1e-6);
    const tau = Math.max(0.05, totalResistanceOhms * capFarads);
    const targetV = Math.max(0, supplyVoltageV - totalForwardDropV);
    const nextV = prevV + (targetV - prevV) * (1 - Math.exp(-safeDt / tau));
    nextState.capacitorVoltages[cap.id] = roundTo(nextV, 4);
    outputs[cap.id].storedVoltageV = roundTo(nextV, 3);
    capacitorBackEmfV += prevV;
  }

  const netDrivingV = Math.max(0, supplyVoltageV - totalForwardDropV - capacitorBackEmfV);
  let loopCurrentMa = roundTo((netDrivingV / totalResistanceOhms) * 1000, 2);

  // Check if any fuse in the active loop blows on overcurrent
  for (const comp of analysis.loopComponents) {
    if (comp.type === 'fuse') {
      const rating = comp.params.fuseRatingMa ?? 50;
      if (loopCurrentMa > rating) {
        nextState.blownFuses[comp.id] = true;
        outputs[comp.id].fuseBlown = true;
        outputs[comp.id].visualEffect = 'fuse_blow';
        faults.push({
          code: 'FUSE_BLOWN',
          componentId: comp.id,
          visualEffect: 'fuse_blow',
          message: `${comp.label} blew because ${loopCurrentMa} mA exceeded its ${rating} mA rating.`
        });
        loopCurrentMa = 0;
      }
    }
  }

  const totalPowerMw = roundTo(supplyVoltageV * loopCurrentMa, 2);
  outputs[battery.id].currentMa = loopCurrentMa;
  outputs[battery.id].voltageDropV = supplyVoltageV;
  outputs[battery.id].powerMw = totalPowerMw;
  outputs[battery.id].active = loopCurrentMa > 0.05;
  outputs[battery.id].intensity = Math.min(1, loopCurrentMa / 30);

  for (const comp of analysis.loopComponents) {
    const compOhms = getComponentEffectiveResistance(comp);
    const vDrop =
      comp.type === 'led'
        ? Math.min(supplyVoltageV, (comp.params.forwardVoltageV ?? 2.0) + (loopCurrentMa / 1000) * compOhms)
        : roundTo((loopCurrentMa / 1000) * compOhms, 3);
    const pMw = roundTo(vDrop * loopCurrentMa, 2);
    const out = outputs[comp.id];

    out.currentMa = loopCurrentMa;
    out.voltageDropV = roundTo(vDrop, 3);
    out.powerMw = pMw;
    out.active = loopCurrentMa > 0.05;

    if (comp.type === 'led') {
      const maxSafeMa = comp.params.maxCurrentMa ?? 25;
      out.intensity = roundTo(Math.min(1.5, loopCurrentMa / 20), 3);
      if (loopCurrentMa > maxSafeMa) {
        const effect = loopCurrentMa > maxSafeMa * 2 ? 'smoke' : 'heat_glow';
        out.visualEffect = effect;
        issues.push({
          code: 'LED_OVERLOAD',
          severity: 'error',
          componentId: comp.id,
          message: `This LED (${comp.label}) is overloaded at ${loopCurrentMa} mA (max safe ${maxSafeMa} mA) — add a larger series resistor!`
        });
        faults.push({
          code: 'OVERLOAD',
          componentId: comp.id,
          visualEffect: effect,
          message: `${comp.label} overheated at ${loopCurrentMa} mA (rated ${maxSafeMa} mA).`
        });
      }
    } else if (comp.type === 'resistor') {
      out.intensity = roundTo(Math.min(1, pMw / 250), 3);
      if (pMw > 250) {
        out.visualEffect = 'heat_glow';
        faults.push({
          code: 'OVERLOAD',
          componentId: comp.id,
          visualEffect: 'heat_glow',
          message: `${comp.label} is dissipating ${pMw} mW (exceeds 250 mW 1/4W rating) and glowing hot!`
        });
      }
    } else if (comp.type === 'motor') {
      const posIdx = analysis.loopPinPath.indexOf(makePinRef(comp.id, 'pos'));
      const negIdx = analysis.loopPinPath.indexOf(makePinRef(comp.id, 'neg'));
      const dir = negIdx >= 0 && posIdx >= 0 && negIdx < posIdx ? -1 : 1;
      out.motorRpm = Math.round(vDrop * 260) * dir;
      out.intensity = roundTo(Math.min(1, Math.abs(out.motorRpm) / 2400), 3);
    } else if (comp.type === 'buzzer') {
      out.intensity = loopCurrentMa > 1 ? roundTo(Math.min(1, loopCurrentMa / 15), 3) : 0;
    } else {
      out.intensity = out.active ? 1 : 0;
    }
  }

  const hasError = issues.some((i) => i.severity === 'error');
  return {
    valid: !hasError,
    issues,
    faults,
    totalCurrentMa: loopCurrentMa,
    totalPowerMw,
    supplyVoltageV,
    effectiveResistanceOhms: roundTo(totalResistanceOhms, 2),
    components: outputs,
    nextState
  };
}
