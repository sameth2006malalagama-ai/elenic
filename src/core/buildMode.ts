// Build Mode State Manager: Undo / Redo / Reset stack + 3 Starter Project Templates + Guided Missions

import { createComponent, stepSimulation, createSimulationState } from '../sim/index.ts';
import type { CircuitComponent, CircuitNetlist, PinRef, StepResult, WireConnection } from '../sim/types.ts';

export interface BuildSnapshot {
  components: CircuitComponent[];
  wires: WireConnection[];
}

export interface StarterTemplate {
  id: string;
  name: string;
  description: string;
  components: CircuitComponent[];
  wires: WireConnection[];
}

export interface GuidedMissionStep {
  id: string;
  title: string;
  check: (netlist: CircuitNetlist, sim: StepResult) => boolean;
}

export interface GuidedMission {
  id: string;
  title: string;
  description: string;
  starterComponents: CircuitComponent[];
  steps: readonly GuidedMissionStep[];
}

export const STARTER_TEMPLATES: readonly StarterTemplate[] = [
  {
    id: 'tpl-led-lamp',
    name: '1. Protected LED Night-Lamp',
    description: '9V Battery + Knife Switch + 330 Ω Resistor + 5mm LED ready to wire and run.',
    components: [
      createComponent('bat1', 'battery', { label: '9V Battery', params: { voltageV: 9 } }),
      createComponent('sw1', 'switch', { label: 'Knife Switch', params: { closed: true } }),
      createComponent('r1', 'resistor', { label: '330 Ω Resistor', params: { resistanceOhms: 330 } }),
      createComponent('led1', 'led', { label: 'Red LED', params: { forwardVoltageV: 2.0, maxCurrentMa: 25 } })
    ],
    wires: [
      { id: 'w1', from: 'bat1:pos', to: 'sw1:in' },
      { id: 'w2', from: 'sw1:out', to: 'r1:a' },
      { id: 'w3', from: 'r1:b', to: 'led1:anode' },
      { id: 'w4', from: 'led1:cathode', to: 'bat1:neg' }
    ]
  },
  {
    id: 'tpl-fused-motor',
    name: '2. Fused DC Motor Fan',
    description: '6V Battery + 200 mA Safety Fuse + Switch + Brushed DC Motor.',
    components: [
      createComponent('bat1', 'battery', { label: '6V Battery', params: { voltageV: 6 } }),
      createComponent('f1', 'fuse', { label: '200mA Fuse', params: { fuseRatingMa: 200 } }),
      createComponent('sw1', 'switch', { label: 'Fan Switch', params: { closed: true } }),
      createComponent('m1', 'motor', { label: 'DC Fan Motor', params: { resistanceOhms: 40 } })
    ],
    wires: [
      { id: 'w1', from: 'bat1:pos', to: 'f1:a' },
      { id: 'w2', from: 'f1:b', to: 'sw1:in' },
      { id: 'w3', from: 'sw1:out', to: 'm1:pos' },
      { id: 'w4', from: 'm1:neg', to: 'bat1:neg' }
    ]
  },
  {
    id: 'tpl-ldr-buzzer',
    name: '3. Light-Activated Buzzer',
    description: '9V Battery + Photoresistor (LDR) + Piezo Buzzer — reacts to sunlight!',
    components: [
      createComponent('bat1', 'battery', { label: '9V Battery', params: { voltageV: 9 } }),
      createComponent('ldr1', 'ldr', { label: 'LDR Sensor', params: { lightPct: 85 } }),
      createComponent('bz1', 'buzzer', { label: 'Piezo Buzzer', params: { frequencyHz: 780 } })
    ],
    wires: [
      { id: 'w1', from: 'bat1:pos', to: 'ldr1:a' },
      { id: 'w2', from: 'ldr1:b', to: 'bz1:pos' },
      { id: 'w3', from: 'bz1:neg', to: 'bat1:neg' }
    ]
  }
];

export const GUIDED_MISSIONS: readonly GuidedMission[] = [
  {
    id: 'mission-first-led',
    title: 'Mission 1: Wire Your First Protected LED Circuit',
    description: 'Wire the battery, 330 Ω resistor, and LED into a safe closed loop with zero faults.',
    starterComponents: [
      createComponent('bat1', 'battery', { label: '9V Battery', params: { voltageV: 9 } }),
      createComponent('r1', 'resistor', { label: '330 Ω Resistor', params: { resistanceOhms: 330 } }),
      createComponent('led1', 'led', { label: 'Red LED', params: { forwardVoltageV: 2.0, maxCurrentMa: 25 } })
    ],
    steps: [
      {
        id: 's1',
        title: 'Attach a wire from Battery (+) to the Resistor',
        check: (net) =>
          net.wires.some(
            (w) =>
              (w.from === 'bat1:pos' && w.to.startsWith('r1:')) ||
              (w.to === 'bat1:pos' && w.from.startsWith('r1:'))
          )
      },
      {
        id: 's2',
        title: 'Connect the Resistor to the LED Anode (+)',
        check: (net) =>
          net.wires.some(
            (w) =>
              (w.from.startsWith('r1:') && w.to === 'led1:anode') ||
              (w.to.startsWith('r1:') && w.from === 'led1:anode')
          )
      },
      {
        id: 's3',
        title: 'Return LED Cathode (-) to Battery (-) and pass validation',
        check: (_net, sim) => sim.valid && sim.faults.length === 0 && sim.totalCurrentMa >= 15
      }
    ]
  },
  {
    id: 'mission-switch-motor',
    title: 'Mission 2: Wire a Switched DC Fan Motor',
    description: 'Wire a 6V battery through a Knife Switch to spin the DC Motor clockwise.',
    starterComponents: [
      createComponent('bat1', 'battery', { label: '6V Battery', params: { voltageV: 6 } }),
      createComponent('sw1', 'switch', { label: 'Fan Switch', params: { closed: true } }),
      createComponent('m1', 'motor', { label: 'DC Fan Motor', params: { resistanceOhms: 40 } })
    ],
    steps: [
      {
        id: 's1',
        title: 'Connect Battery (+) to the Fan Switch',
        check: (net) =>
          net.wires.some(
            (w) =>
              (w.from === 'bat1:pos' && w.to.startsWith('sw1:')) ||
              (w.to === 'bat1:pos' && w.from.startsWith('sw1:'))
          )
      },
      {
        id: 's2',
        title: 'Wire Switch output to Motor (+) and Motor (-) back to Battery (-)',
        check: (_net, sim) => sim.valid && (sim.components['m1']?.motorRpm ?? 0) > 500
      }
    ]
  }
];

function cloneSnapshot(snap: BuildSnapshot): BuildSnapshot {
  return {
    components: snap.components.map((c) => ({ ...c, pins: [...c.pins], params: { ...c.params } })),
    wires: snap.wires.map((w) => ({ ...w }))
  };
}

export class BuildHistoryManager {
  private undoStack: BuildSnapshot[] = [];
  private redoStack: BuildSnapshot[] = [];
  private initial: BuildSnapshot;
  private current: BuildSnapshot;

  constructor(initial: BuildSnapshot) {
    this.initial = cloneSnapshot(initial);
    this.current = cloneSnapshot(initial);
  }

  public getSnapshot(): BuildSnapshot {
    return cloneSnapshot(this.current);
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public commit(next: BuildSnapshot): BuildSnapshot {
    this.undoStack.push(cloneSnapshot(this.current));
    this.redoStack = [];
    this.current = cloneSnapshot(next);
    return this.getSnapshot();
  }

  public addWire(from: PinRef, to: PinRef): BuildSnapshot {
    if (from === to) return this.getSnapshot();
    const exists = this.current.wires.some(
      (w) => (w.from === from && w.to === to) || (w.from === to && w.to === from)
    );
    if (exists) return this.getSnapshot();
    const next = cloneSnapshot(this.current);
    next.wires.push({ id: `w-${Date.now().toString(36)}-${next.wires.length + 1}`, from, to });
    return this.commit(next);
  }

  public removeWire(wireId: string): BuildSnapshot {
    const next = cloneSnapshot(this.current);
    next.wires = next.wires.filter((w) => w.id !== wireId);
    return this.commit(next);
  }

  public undo(): BuildSnapshot {
    const prev = this.undoStack.pop();
    if (!prev) return this.getSnapshot();
    this.redoStack.push(cloneSnapshot(this.current));
    this.current = prev;
    return this.getSnapshot();
  }

  public redo(): BuildSnapshot {
    const next = this.redoStack.pop();
    if (!next) return this.getSnapshot();
    this.undoStack.push(cloneSnapshot(this.current));
    this.current = next;
    return this.getSnapshot();
  }

  public reset(): BuildSnapshot {
    return this.commit(this.initial);
  }

  public evaluate(): StepResult {
    return stepSimulation(this.current, createSimulationState(), 0.05);
  }
}
