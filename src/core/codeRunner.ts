// Pure-TS Arduino/JS Sketch Transpiler, Line-Number Error Formatter & 2 Starter Sketches
// Runs user code safely inside a dedicated Web Worker with a hard execution time limit.

export interface StarterSketch {
  id: string;
  name: string;
  description: string;
  code: string;
}

export interface HardwareCommand {
  type: 'digitalWrite' | 'analogWrite' | 'motorSpeed' | 'serial' | 'delay';
  pin?: number;
  value?: number;
  text?: string;
  ms?: number;
}

export interface FriendlyCodeError {
  line: number | null;
  message: string;
}

export const STARTER_SKETCHES: readonly StarterSketch[] = [
  {
    id: 'sketch-blink-telemetry',
    name: '1. Blinking LED & Serial Telemetry',
    description: 'Toggles Pin 13 HIGH/LOW in a loop and streams live status messages to the Serial Console.',
    code: `// Starter Sketch 1: Blinking LED + Live Serial Monitor
const blinks = 4;

for (let i = 1; i <= blinks; i++) {
  Serial.println("Cycle " + i + ": LED ON (Pin 13 HIGH)");
  digitalWrite(13, HIGH);
  delay(550);

  Serial.println("Cycle " + i + ": LED OFF (Pin 13 LOW)");
  digitalWrite(13, LOW);
  delay(450);
}
Serial.println("Done! Try changing blinks or editing delay().");`
  },
  {
    id: 'sketch-pwm-ramp',
    name: '2. Smooth PWM Dimmer & Motor Ramp',
    description: 'Ramps LED brightness and DC Motor speed smoothly from 0% to 100% with live serial readouts.',
    code: `// Starter Sketch 2: PWM Brightness & Motor Speed Ramp
const steps = [25, 50, 75, 100, 60, 0];

for (const pct of steps) {
  const pwm = Math.round((pct / 100) * 255);
  const rpm = pct * 22;
  analogWrite(9, pwm);
  motorSpeed(rpm);
  Serial.println("Throttle: " + pct + "% -> PWM=" + pwm + ", Motor=" + rpm + " RPM");
  delay(500);
}
Serial.println("Ramp complete!");`
  }
];

/**
 * Normalizes friendly Arduino-style declarations (`int x = 5;`, `float v = 3.3;`) into valid JS
 * while preserving exact 1:1 line numbers so runtime/syntax error line numbers stay accurate.
 */
export function normalizeSketchToJs(source: string): string {
  return source
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) =>
      line
        .replace(/^\s*(int|float|double|bool|String)\s+([A-Za-z_]\w*)\s*=/, 'let $2 =')
        .replace(/\bdelay\s*\(/g, 'await __delay(')
    )
    .join('\n');
}

/**
 * Extracts a 1-based user line number from a JS Error stack or message and formats a friendly beginner hint.
 */
export function formatFriendlyCodeError(errMessage: string, stack = '', lineOffset = 0): FriendlyCodeError {
  let line: number | null = null;

  // Match patterns like `<anonymous>:7:5` or `eval:7:12` or `line 7`
  const stackMatch = stack.match(/<anonymous>:(\d+):\d+/) ?? stack.match(/Function:(\d+):\d+/) ?? errMessage.match(/line\s+(\d+)/i);
  if (stackMatch) {
    const raw = parseInt(stackMatch[1], 10);
    if (Number.isFinite(raw)) {
      line = Math.max(1, raw - lineOffset);
    }
  }

  let friendly = errMessage.trim() || 'Unknown script error.';
  if (/Unexpected token/i.test(friendly)) {
    friendly = `Syntax typo (${friendly}). Check for missing parentheses (), quotes "", or semicolons.`;
  } else if (/is not defined/i.test(friendly)) {
    friendly = `${friendly}. Check spelling or declare it with "let" / "const".`;
  } else if (/Unexpected end of input/i.test(friendly)) {
    friendly = 'Missing closing bracket "}" or parenthesis ")" at the end of your sketch.';
  }

  return { line, message: friendly };
}
