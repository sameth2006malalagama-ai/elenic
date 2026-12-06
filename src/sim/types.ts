// Pure TypeScript Component, Netlist, Fault, and Simulation State Definitions (ZERO Three.js or DOM imports)

export type ComponentType =
  | 'battery'
  | 'resistor'
  | 'led'
  | 'switch'
  | 'capacitor'
  | 'potentiometer'
  | 'fuse'
  | 'motor'
  | 'buzzer'
  | 'ldr';

export type PinRef = `${string}:${string}`;

export interface ComponentParams {
  /** Battery supply voltage (V) */
  voltageV?: number;
  /** Resistor or Potentiometer total resistance (Ohms) */
  resistanceOhms?: number;
  /** Potentiometer wiper ratio (0..1) */
  wiperRatio?: number;
  /** LED forward voltage drop (V), e.g., 2.0V for red */
  forwardVoltageV?: number;
  /** LED max safe continuous current (mA), e.g., 25mA */
  maxCurrentMa?: number;
  /** Switch closed state */
  closed?: boolean;
  /** Capacitor capacitance in microfarads (uF) */
  capacitanceUf?: number;
  /** Fuse trip threshold (mA) */
  fuseRatingMa?: number;
  /** LDR illumination percentage (0 = dark, 100 = bright) */
  lightPct?: number;
  /** Buzzer nominal tone frequency (Hz) */
  frequencyHz?: number;
}

export interface CircuitComponent {
  id: string;
  type: ComponentType;
  label: string;
  pins: readonly string[];
  params: ComponentParams;
}

export interface WireConnection {
  id: string;
  from: PinRef;
  to: PinRef;
}

export interface CircuitNetlist {
  components: CircuitComponent[];
  wires: WireConnection[];
}

export type ValidationErrorCode =
  | 'NO_BATTERY'
  | 'EMPTY_WIRING'
  | 'UNKNOWN_PIN'
  | 'SELF_WIRE'
  | 'OPEN_CIRCUIT'
  | 'LED_NO_RETURN_PATH'
  | 'UNCONNECTED_COMPONENT'
  | 'SHORT_CIRCUIT'
  | 'REVERSE_LED_POLARITY'
  | 'LED_OVERLOAD';

export interface ValidationIssue {
  code: ValidationErrorCode;
  severity: 'error' | 'warning';
  componentId?: string;
  message: string;
}

export type FaultVisualEffect = 'none' | 'heat_glow' | 'smoke' | 'fuse_blow' | 'reverse_block';

export interface ComponentFault {
  code: 'SHORT_CIRCUIT' | 'OVERLOAD' | 'WRONG_POLARITY' | 'FUSE_BLOWN';
  componentId: string;
  visualEffect: FaultVisualEffect;
  message: string;
}

export interface ComponentSimOutput {
  id: string;
  type: ComponentType;
  currentMa: number;
  voltageDropV: number;
  powerMw: number;
  active: boolean;
  /** Normalized 0..1 intensity (LED brightness, motor speed factor, buzzer level) */
  intensity: number;
  /** Motor RPM (+CW / -CCW) */
  motorRpm?: number;
  /** Capacitor stored voltage (V) */
  storedVoltageV?: number;
  /** Fuse intact vs blown */
  fuseBlown?: boolean;
  visualEffect: FaultVisualEffect;
}

export interface SimulationState {
  tick: number;
  elapsedSec: number;
  capacitorVoltages: Record<string, number>;
  blownFuses: Record<string, boolean>;
}

export interface StepResult {
  valid: boolean;
  issues: ValidationIssue[];
  faults: ComponentFault[];
  totalCurrentMa: number;
  totalPowerMw: number;
  supplyVoltageV: number;
  effectiveResistanceOhms: number;
  components: Record<string, ComponentSimOutput>;
  nextState: SimulationState;
}
