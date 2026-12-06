// Pure TypeScript Connection Graph & Circuit Validation Engine (ZERO Three.js imports)
// Produces clear, friendly human error messages for every wiring problem.

import type {
  CircuitComponent,
  CircuitNetlist,
  PinRef,
  SimulationState,
  ValidationIssue
} from './types.ts';

export interface GraphPathAnalysis {
  battery: CircuitComponent | null;
  issues: ValidationIssue[];
  /** True if battery:pos connects directly to battery:neg via zero-resistance wires/closed switches/intact fuses */
  isShortCircuit: boolean;
  /** Ordered sequence of PinRefs along the primary closed loop from battery:pos -> battery:neg */
  loopPinPath: PinRef[];
  /** Components traversed in the active loop in order from (+) to (-) */
  loopComponents: CircuitComponent[];
  /** True if a loop exists structurally but an open switch or blown fuse currently blocks current */
  blockedByOpenElement: boolean;
  /** IDs of LEDs wired backwards (cathode closer to battery + than anode) */
  reversedLedIds: string[];
}

export function makePinRef(componentId: string, pinName: string): PinRef {
  return `${componentId}:${pinName}`;
}

export function parsePinRef(ref: PinRef): { componentId: string; pinName: string } {
  const idx = ref.indexOf(':');
  if (idx === -1) return { componentId: ref, pinName: '' };
  return { componentId: ref.slice(0, idx), pinName: ref.slice(idx + 1) };
}

function addUndirectedEdge(adj: Map<PinRef, Set<PinRef>>, a: PinRef, b: PinRef): void {
  let setA = adj.get(a);
  if (!setA) {
    setA = new Set();
    adj.set(a, setA);
  }
  let setB = adj.get(b);
  if (!setB) {
    setB = new Set();
    adj.set(b, setB);
  }
  setA.add(b);
  setB.add(a);
}

function findShortestPath(adj: Map<PinRef, Set<PinRef>>, start: PinRef, goal: PinRef): PinRef[] {
  if (start === goal) return [start];
  const visited = new Set<PinRef>([start]);
  const parent = new Map<PinRef, PinRef>();
  const queue: PinRef[] = [start];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr === goal) {
      const path: PinRef[] = [];
      let node: PinRef | undefined = goal;
      while (node) {
        path.unshift(node);
        node = parent.get(node);
      }
      return path;
    }
    const neighbors = adj.get(curr);
    if (!neighbors) continue;
    for (const next of neighbors) {
      if (!visited.has(next)) {
        visited.add(next);
        parent.set(next, curr);
        queue.push(next);
      }
    }
  }
  return [];
}

function canReach(adj: Map<PinRef, Set<PinRef>>, start: PinRef, goal: PinRef): boolean {
  return findShortestPath(adj, start, goal).length > 0;
}

/**
 * Validates the netlist connection graph and returns friendly beginner diagnostics
 * alongside the active conducting loop path.
 */
export function analyzeCircuitGraph(
  netlist: CircuitNetlist,
  state?: Pick<SimulationState, 'blownFuses'>
): GraphPathAnalysis {
  const issues: ValidationIssue[] = [];
  const compMap = new Map<string, CircuitComponent>();
  const validPins = new Set<PinRef>();

  for (const comp of netlist.components) {
    compMap.set(comp.id, comp);
    for (const p of comp.pins) {
      validPins.add(makePinRef(comp.id, p));
    }
  }

  const battery = netlist.components.find((c) => c.type === 'battery') ?? null;
  if (!battery) {
    issues.push({
      code: 'NO_BATTERY',
      severity: 'error',
      message: 'Add a battery to power this circuit — there is no voltage source on the workbench.'
    });
    return {
      battery: null,
      issues,
      isShortCircuit: false,
      loopPinPath: [],
      loopComponents: [],
      blockedByOpenElement: false,
      reversedLedIds: []
    };
  }

  if (netlist.wires.length === 0) {
    issues.push({
      code: 'EMPTY_WIRING',
      severity: 'error',
      message: 'No wires connected yet — connect a wire from the battery (+) terminal to start your loop.'
    });
    return {
      battery,
      issues,
      isShortCircuit: false,
      loopPinPath: [],
      loopComponents: [],
      blockedByOpenElement: false,
      reversedLedIds: []
    };
  }

  // Build wire-only adjacency and validate pin references
  const wireAdj = new Map<PinRef, Set<PinRef>>();
  const connectedComponents = new Set<string>();

  for (const wire of netlist.wires) {
    if (!validPins.has(wire.from)) {
      issues.push({
        code: 'UNKNOWN_PIN',
        severity: 'error',
        message: `Wire "${wire.id}" refers to an unknown pin "${wire.from}".`
      });
      continue;
    }
    if (!validPins.has(wire.to)) {
      issues.push({
        code: 'UNKNOWN_PIN',
        severity: 'error',
        message: `Wire "${wire.id}" refers to an unknown pin "${wire.to}".`
      });
      continue;
    }
    if (wire.from === wire.to) {
      issues.push({
        code: 'SELF_WIRE',
        severity: 'error',
        message: `Wire "${wire.id}" connects pin "${wire.from}" back to itself — connect two different pins instead.`
      });
      continue;
    }
    addUndirectedEdge(wireAdj, wire.from, wire.to);
    connectedComponents.add(parsePinRef(wire.from).componentId);
    connectedComponents.add(parsePinRef(wire.to).componentId);
  }

  // Flag any component sitting on the bench with zero wires attached
  for (const comp of netlist.components) {
    if (!connectedComponents.has(comp.id)) {
      issues.push({
        code: 'UNCONNECTED_COMPONENT',
        severity: 'warning',
        componentId: comp.id,
        message: `${comp.label} is not wired into the circuit yet.`
      });
    }
  }

  const batPos = makePinRef(battery.id, 'pos');
  const batNeg = makePinRef(battery.id, 'neg');

  // 1. Short-circuit check: battery:pos reaches battery:neg using only wires + closed switches + intact fuses
  const zeroOhmAdj = new Map<PinRef, Set<PinRef>>();
  for (const [pin, neighbors] of wireAdj.entries()) {
    zeroOhmAdj.set(pin, new Set(neighbors));
  }
  for (const comp of netlist.components) {
    if (comp.type === 'switch' && comp.params.closed !== false) {
      addUndirectedEdge(zeroOhmAdj, makePinRef(comp.id, 'in'), makePinRef(comp.id, 'out'));
    }
    if (comp.type === 'fuse' && !state?.blownFuses[comp.id]) {
      addUndirectedEdge(zeroOhmAdj, makePinRef(comp.id, 'a'), makePinRef(comp.id, 'b'));
    }
  }

  const shortPath = findShortestPath(zeroOhmAdj, batPos, batNeg);
  const isShortCircuit = shortPath.length > 0;
  if (isShortCircuit) {
    issues.push({
      code: 'SHORT_CIRCUIT',
      severity: 'error',
      componentId: battery.id,
      message: 'Short circuit! Battery (+) is connected straight to Battery (-) with no load to limit current.'
    });
  }

  // 2. Build active conducting graph (includes all components except open switches & blown fuses)
  const activeAdj = new Map<PinRef, Set<PinRef>>();
  const structuralAdj = new Map<PinRef, Set<PinRef>>();
  for (const [pin, neighbors] of wireAdj.entries()) {
    activeAdj.set(pin, new Set(neighbors));
    structuralAdj.set(pin, new Set(neighbors));
  }

  for (const comp of netlist.components) {
    if (comp.type === 'battery') continue;

    const pairs: [PinRef, PinRef][] =
      comp.type === 'potentiometer'
        ? [
            [makePinRef(comp.id, 'a'), makePinRef(comp.id, 'wiper')],
            [makePinRef(comp.id, 'wiper'), makePinRef(comp.id, 'b')],
            [makePinRef(comp.id, 'a'), makePinRef(comp.id, 'b')]
          ]
        : [[makePinRef(comp.id, comp.pins[0]), makePinRef(comp.id, comp.pins[1])]];

    for (const [p1, p2] of pairs) {
      addUndirectedEdge(structuralAdj, p1, p2);
    }

    const isOpenSwitch = comp.type === 'switch' && comp.params.closed === false;
    const isBlownFuse = comp.type === 'fuse' && Boolean(state?.blownFuses[comp.id]);
    if (!isOpenSwitch && !isBlownFuse) {
      for (const [p1, p2] of pairs) {
        addUndirectedEdge(activeAdj, p1, p2);
      }
    }
  }

  const loopPinPath = isShortCircuit ? shortPath : findShortestPath(activeAdj, batPos, batNeg);
  const structuralLoop = findShortestPath(structuralAdj, batPos, batNeg);
  const blockedByOpenElement = loopPinPath.length === 0 && structuralLoop.length > 0;

  if (loopPinPath.length === 0 && !blockedByOpenElement) {
    // Give a specific beginner-friendly LED diagnostic if an LED is connected to (+) but has no path back to (-)
    const leds = netlist.components.filter((c) => c.type === 'led');
    let emittedSpecificLedMsg = false;
    for (const led of leds) {
      const anode = makePinRef(led.id, 'anode');
      const cathode = makePinRef(led.id, 'cathode');
      const reachesPos = canReach(structuralAdj, batPos, anode) || canReach(structuralAdj, batPos, cathode);
      const reachesNeg = canReach(structuralAdj, batNeg, cathode) || canReach(structuralAdj, batNeg, anode);
      if (reachesPos && !reachesNeg) {
        issues.push({
          code: 'LED_NO_RETURN_PATH',
          severity: 'error',
          componentId: led.id,
          message: `This LED (${led.label}) has no path back to the battery (-) terminal.`
        });
        emittedSpecificLedMsg = true;
      }
    }

    if (!emittedSpecificLedMsg) {
      issues.push({
        code: 'OPEN_CIRCUIT',
        severity: 'error',
        message: 'Open circuit: current needs a complete closed loop from Battery (+) through your parts and back to Battery (-).'
      });
    }
  }

  // Extract ordered components in the active loop and check LED polarity
  const loopComponents: CircuitComponent[] = [];
  const seenComp = new Set<string>();
  for (const pinRef of loopPinPath) {
    const { componentId } = parsePinRef(pinRef);
    if (componentId === battery.id || seenComp.has(componentId)) continue;
    const comp = compMap.get(componentId);
    if (comp) {
      seenComp.add(componentId);
      loopComponents.push(comp);
    }
  }

  const reversedLedIds: string[] = [];
  for (const comp of loopComponents) {
    if (comp.type === 'led') {
      const anodeIdx = loopPinPath.indexOf(makePinRef(comp.id, 'anode'));
      const cathodeIdx = loopPinPath.indexOf(makePinRef(comp.id, 'cathode'));
      if (anodeIdx >= 0 && cathodeIdx >= 0 && cathodeIdx < anodeIdx) {
        reversedLedIds.push(comp.id);
        issues.push({
          code: 'REVERSE_LED_POLARITY',
          severity: 'error',
          componentId: comp.id,
          message: `This LED (${comp.label}) is wired backwards — connect its Anode (+) toward the battery (+) side and Cathode (-) toward Ground.`
        });
      }
    }
  }

  return {
    battery,
    issues,
    isShortCircuit,
    loopPinPath,
    loopComponents,
    blockedByOpenElement,
    reversedLedIds
  };
}
