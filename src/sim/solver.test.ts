import { describe, it, expect } from 'vitest';
import {
  createComponent,
  createSimulationState,
  stepSimulation,
  computeLdrResistance,
  type CircuitNetlist
} from './index.ts';

describe('Pure-TS DC Circuit Solver, Graph Validation & Fault System (src/sim)', () => {
  it('1. returns friendly NO_BATTERY error when no battery is present', () => {
    const netlist: CircuitNetlist = {
      components: [createComponent('r1', 'resistor'), createComponent('led1', 'led')],
      wires: [{ id: 'w1', from: 'r1:b', to: 'led1:anode' }]
    };
    const res = stepSimulation(netlist, createSimulationState());
    expect(res.valid).toBe(false);
    expect(res.issues.some((i) => i.code === 'NO_BATTERY' && /Add a battery/i.test(i.message))).toBe(true);
  });

  it('2. returns friendly EMPTY_WIRING error when no wires are attached', () => {
    const netlist: CircuitNetlist = {
      components: [createComponent('bat1', 'battery'), createComponent('led1', 'led')],
      wires: []
    };
    const res = stepSimulation(netlist, createSimulationState());
    expect(res.valid).toBe(false);
    expect(res.issues.some((i) => i.code === 'EMPTY_WIRING' && /No wires connected/i.test(i.message))).toBe(true);
  });

  it('3. returns UNKNOWN_PIN error when a wire references a nonexistent pin', () => {
    const netlist: CircuitNetlist = {
      components: [createComponent('bat1', 'battery')],
      wires: [{ id: 'w-bad', from: 'bat1:pos', to: 'ghost:pin99' }]
    };
    const res = stepSimulation(netlist, createSimulationState());
    expect(res.valid).toBe(false);
    expect(res.issues.some((i) => i.code === 'UNKNOWN_PIN' && i.message.includes('ghost:pin99'))).toBe(true);
  });

  it('4. returns SELF_WIRE error when a wire connects a pin to itself', () => {
    const netlist: CircuitNetlist = {
      components: [createComponent('bat1', 'battery')],
      wires: [{ id: 'w-self', from: 'bat1:pos', to: 'bat1:pos' }]
    };
    const res = stepSimulation(netlist, createSimulationState());
    expect(res.valid).toBe(false);
    expect(res.issues.some((i) => i.code === 'SELF_WIRE' && /back to itself/i.test(i.message))).toBe(true);
  });

  it('5. returns specific LED_NO_RETURN_PATH error when LED connects to (+) without path back to (-)', () => {
    const netlist: CircuitNetlist = {
      components: [createComponent('bat1', 'battery'), createComponent('led1', 'led', { label: 'Red LED' })],
      wires: [{ id: 'w1', from: 'bat1:pos', to: 'led1:anode' }]
    };
    const res = stepSimulation(netlist, createSimulationState());
    expect(res.valid).toBe(false);
    expect(
      res.issues.some((i) => i.code === 'LED_NO_RETURN_PATH' && /has no path back to the battery/i.test(i.message))
    ).toBe(true);
  });

  it('6. returns generic OPEN_CIRCUIT error when non-LED loop is incomplete', () => {
    const netlist: CircuitNetlist = {
      components: [createComponent('bat1', 'battery'), createComponent('r1', 'resistor')],
      wires: [{ id: 'w1', from: 'bat1:pos', to: 'r1:a' }]
    };
    const res = stepSimulation(netlist, createSimulationState());
    expect(res.valid).toBe(false);
    expect(res.issues.some((i) => i.code === 'OPEN_CIRCUIT' && /complete closed loop/i.test(i.message))).toBe(true);
  });

  it('7. emits UNCONNECTED_COMPONENT warning for an unused part sitting on the bench', () => {
    const netlist: CircuitNetlist = {
      components: [
        createComponent('bat1', 'battery', { params: { voltageV: 9 } }),
        createComponent('r1', 'resistor', { params: { resistanceOhms: 330 } }),
        createComponent('led1', 'led'),
        createComponent('extra', 'buzzer', { label: 'Spare Buzzer' })
      ],
      wires: [
        { id: 'w1', from: 'bat1:pos', to: 'r1:a' },
        { id: 'w2', from: 'r1:b', to: 'led1:anode' },
        { id: 'w3', from: 'led1:cathode', to: 'bat1:neg' }
      ]
    };
    const res = stepSimulation(netlist, createSimulationState());
    expect(res.valid).toBe(true);
    expect(res.issues.some((i) => i.code === 'UNCONNECTED_COMPONENT' && i.severity === 'warning' && i.componentId === 'extra')).toBe(true);
  });

  it('8. detects SHORT_CIRCUIT directly across battery and emits smoke fault', () => {
    const netlist: CircuitNetlist = {
      components: [createComponent('bat1', 'battery', { params: { voltageV: 9 } })],
      wires: [{ id: 'w-short', from: 'bat1:pos', to: 'bat1:neg' }]
    };
    const res = stepSimulation(netlist, createSimulationState());
    expect(res.valid).toBe(false);
    expect(res.issues.some((i) => i.code === 'SHORT_CIRCUIT')).toBe(true);
    expect(res.faults.some((f) => f.code === 'SHORT_CIRCUIT' && f.visualEffect === 'smoke')).toBe(true);
    expect(res.components['bat1'].visualEffect).toBe('smoke');
  });

  it('9. detects REVERSE_LED_POLARITY, blocks current, and emits reverse_block fault', () => {
    const netlist: CircuitNetlist = {
      components: [
        createComponent('bat1', 'battery', { params: { voltageV: 9 } }),
        createComponent('r1', 'resistor', { params: { resistanceOhms: 330 } }),
        createComponent('led1', 'led')
      ],
      wires: [
        { id: 'w1', from: 'bat1:pos', to: 'r1:a' },
        { id: 'w2', from: 'r1:b', to: 'led1:cathode' },
        { id: 'w3', from: 'led1:anode', to: 'bat1:neg' }
      ]
    };
    const res = stepSimulation(netlist, createSimulationState());
    expect(res.valid).toBe(false);
    expect(res.totalCurrentMa).toBe(0);
    expect(res.issues.some((i) => i.code === 'REVERSE_LED_POLARITY' && /wired backwards/i.test(i.message))).toBe(true);
    expect(res.faults.some((f) => f.code === 'WRONG_POLARITY' && f.visualEffect === 'reverse_block')).toBe(true);
  });

  it('10. solves a healthy protected 9V + 330Ω + LED circuit with ~20 mA and zero faults', () => {
    const netlist: CircuitNetlist = {
      components: [
        createComponent('bat1', 'battery', { params: { voltageV: 9 } }),
        createComponent('r1', 'resistor', { params: { resistanceOhms: 330 } }),
        createComponent('led1', 'led', { params: { forwardVoltageV: 2.0, maxCurrentMa: 25 } })
      ],
      wires: [
        { id: 'w1', from: 'bat1:pos', to: 'r1:a' },
        { id: 'w2', from: 'r1:b', to: 'led1:anode' },
        { id: 'w3', from: 'led1:cathode', to: 'bat1:neg' }
      ]
    };
    const res = stepSimulation(netlist, createSimulationState());
    expect(res.valid).toBe(true);
    expect(res.faults).toHaveLength(0);
    expect(res.totalCurrentMa).toBeGreaterThan(19);
    expect(res.totalCurrentMa).toBeLessThan(21.5);
    expect(res.components['led1'].active).toBe(true);
    expect(res.components['led1'].visualEffect).toBe('none');
  });

  it('11. triggers LED_OVERLOAD with heat_glow when LED current is moderately above maxCurrentMa', () => {
    const netlist: CircuitNetlist = {
      components: [
        createComponent('bat1', 'battery', { params: { voltageV: 9 } }),
        createComponent('r1', 'resistor', { params: { resistanceOhms: 180 } }),
        createComponent('led1', 'led', { params: { forwardVoltageV: 2.0, maxCurrentMa: 25 } })
      ],
      wires: [
        { id: 'w1', from: 'bat1:pos', to: 'r1:a' },
        { id: 'w2', from: 'r1:b', to: 'led1:anode' },
        { id: 'w3', from: 'led1:cathode', to: 'bat1:neg' }
      ]
    };
    const res = stepSimulation(netlist, createSimulationState());
    expect(res.valid).toBe(false);
    expect(res.issues.some((i) => i.code === 'LED_OVERLOAD')).toBe(true);
    expect(res.components['led1'].visualEffect).toBe('heat_glow');
  });

  it('12. triggers LED smoke fault when LED is wired directly across 9V with no resistor', () => {
    const netlist: CircuitNetlist = {
      components: [
        createComponent('bat1', 'battery', { params: { voltageV: 9 } }),
        createComponent('led1', 'led', { params: { forwardVoltageV: 2.0, maxCurrentMa: 25 } })
      ],
      wires: [
        { id: 'w1', from: 'bat1:pos', to: 'led1:anode' },
        { id: 'w2', from: 'led1:cathode', to: 'bat1:neg' }
      ]
    };
    const res = stepSimulation(netlist, createSimulationState());
    expect(res.valid).toBe(false);
    expect(res.components['led1'].visualEffect).toBe('smoke');
    expect(res.faults.some((f) => f.code === 'OVERLOAD' && f.visualEffect === 'smoke')).toBe(true);
  });

  it('13. triggers resistor heat_glow fault when resistor exceeds 250 mW 1/4W power rating', () => {
    const netlist: CircuitNetlist = {
      components: [
        createComponent('bat1', 'battery', { params: { voltageV: 12 } }),
        createComponent('r1', 'resistor', { params: { resistanceOhms: 100 } })
      ],
      wires: [
        { id: 'w1', from: 'bat1:pos', to: 'r1:a' },
        { id: 'w2', from: 'r1:b', to: 'bat1:neg' }
      ]
    };
    const res = stepSimulation(netlist, createSimulationState());
    expect(res.components['r1'].powerMw).toBeGreaterThan(250);
    expect(res.components['r1'].visualEffect).toBe('heat_glow');
    expect(res.faults.some((f) => f.componentId === 'r1' && f.visualEffect === 'heat_glow')).toBe(true);
  });

  it('14. blows a fuse on overcurrent and persists blown state on the next step (0 mA)', () => {
    const netlist: CircuitNetlist = {
      components: [
        createComponent('bat1', 'battery', { params: { voltageV: 9 } }),
        createComponent('f1', 'fuse', { params: { fuseRatingMa: 50 } }),
        createComponent('r1', 'resistor', { params: { resistanceOhms: 50 } })
      ],
      wires: [
        { id: 'w1', from: 'bat1:pos', to: 'f1:a' },
        { id: 'w2', from: 'f1:b', to: 'r1:a' },
        { id: 'w3', from: 'r1:b', to: 'bat1:neg' }
      ]
    };

    const step1 = stepSimulation(netlist, createSimulationState());
    expect(step1.faults.some((f) => f.code === 'FUSE_BLOWN' && f.visualEffect === 'fuse_blow')).toBe(true);
    expect(step1.nextState.blownFuses['f1']).toBe(true);
    expect(step1.totalCurrentMa).toBe(0);

    // Next step remains safely open because fuse stays blown
    const step2 = stepSimulation(netlist, step1.nextState);
    expect(step2.totalCurrentMa).toBe(0);
    expect(step2.components['f1'].fuseBlown).toBe(true);
    expect(step2.components['f1'].visualEffect).toBe('fuse_blow');
  });

  it('15. stops current cleanly (with valid=true) when an in-loop toggle switch is open', () => {
    const netlist: CircuitNetlist = {
      components: [
        createComponent('bat1', 'battery', { params: { voltageV: 9 } }),
        createComponent('sw1', 'switch', { params: { closed: false } }),
        createComponent('r1', 'resistor', { params: { resistanceOhms: 330 } }),
        createComponent('led1', 'led')
      ],
      wires: [
        { id: 'w1', from: 'bat1:pos', to: 'sw1:in' },
        { id: 'w2', from: 'sw1:out', to: 'r1:a' },
        { id: 'w3', from: 'r1:b', to: 'led1:anode' },
        { id: 'w4', from: 'led1:cathode', to: 'bat1:neg' }
      ]
    };
    const res = stepSimulation(netlist, createSimulationState());
    expect(res.valid).toBe(true);
    expect(res.totalCurrentMa).toBe(0);
    expect(res.components['led1'].active).toBe(false);
  });

  it('16. charges a series capacitor deterministically over multiple steps', () => {
    const netlist: CircuitNetlist = {
      components: [
        createComponent('bat1', 'battery', { params: { voltageV: 9 } }),
        createComponent('r1', 'resistor', { params: { resistanceOhms: 1000 } }),
        createComponent('c1', 'capacitor', { params: { capacitanceUf: 500 } })
      ],
      wires: [
        { id: 'w1', from: 'bat1:pos', to: 'r1:a' },
        { id: 'w2', from: 'r1:b', to: 'c1:pos' },
        { id: 'w3', from: 'c1:neg', to: 'bat1:neg' }
      ]
    };

    let state = createSimulationState();
    const s1 = stepSimulation(netlist, state, 0.25);
    state = s1.nextState;
    const s2 = stepSimulation(netlist, state, 0.25);
    expect(s1.components['c1'].storedVoltageV!).toBeGreaterThan(0);
    expect(s2.components['c1'].storedVoltageV!).toBeGreaterThan(s1.components['c1'].storedVoltageV!);
    expect(s2.totalCurrentMa).toBeLessThan(s1.totalCurrentMa); // Charging current tapers as cap fills
  });

  it('17. spins a DC motor clockwise (+RPM) and reverses to CCW (-RPM) when polarity is flipped', () => {
    const cwNet: CircuitNetlist = {
      components: [
        createComponent('bat1', 'battery', { params: { voltageV: 6 } }),
        createComponent('m1', 'motor')
      ],
      wires: [
        { id: 'w1', from: 'bat1:pos', to: 'm1:pos' },
        { id: 'w2', from: 'm1:neg', to: 'bat1:neg' }
      ]
    };
    const ccwNet: CircuitNetlist = {
      components: cwNet.components,
      wires: [
        { id: 'w1', from: 'bat1:pos', to: 'm1:neg' },
        { id: 'w2', from: 'm1:pos', to: 'bat1:neg' }
      ]
    };

    const cwRes = stepSimulation(cwNet, createSimulationState());
    const ccwRes = stepSimulation(ccwNet, createSimulationState());
    expect(cwRes.components['m1'].motorRpm!).toBeGreaterThan(1000);
    expect(ccwRes.components['m1'].motorRpm!).toBeLessThan(-1000);
  });

  it('18. varies LDR resistance with light level and is 100% deterministic for identical inputs', () => {
    expect(computeLdrResistance(100)).toBe(200);
    expect(computeLdrResistance(0)).toBe(15000);

    const netlist: CircuitNetlist = {
      components: [
        createComponent('bat1', 'battery', { params: { voltageV: 9 } }),
        createComponent('ldr1', 'ldr', { params: { lightPct: 90 } }),
        createComponent('led1', 'led')
      ],
      wires: [
        { id: 'w1', from: 'bat1:pos', to: 'ldr1:a' },
        { id: 'w2', from: 'ldr1:b', to: 'led1:anode' },
        { id: 'w3', from: 'led1:cathode', to: 'bat1:neg' }
      ]
    };

    const initial = createSimulationState();
    const runA = stepSimulation(netlist, initial, 0.05);
    const runB = stepSimulation(netlist, initial, 0.05);
    expect(runA).toEqual(runB);
  });
});
