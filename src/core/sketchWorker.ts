// Sandboxed Web Worker for executing user Elenic sketches safely off the main thread.
// Prevents infinite loops from freezing the UI (main thread terminates the worker on timeout).

import { normalizeSketchToJs, formatFriendlyCodeError, type HardwareCommand } from './codeRunner.ts';

interface WorkerRunRequest {
  code: string;
  maxCommands: number;
}

self.onmessage = async (event: MessageEvent<WorkerRunRequest>) => {
  const { code, maxCommands } = event.data;
  let commandCount = 0;

  const emit = (cmd: HardwareCommand) => {
    commandCount++;
    if (commandCount > maxCommands) {
      throw new Error(`Too many commands (${maxCommands}+). Check for an infinite loop without delay().`);
    }
    self.postMessage({ kind: 'command', command: cmd });
  };

  const api = {
    HIGH: 1,
    LOW: 0,
    INPUT: 0,
    OUTPUT: 1,
    pinMode: (_pin: number, _mode: number) => {},
    digitalWrite: (pin: number, val: number) => {
      emit({ type: 'digitalWrite', pin: Number(pin), value: val ? 1 : 0 });
    },
    analogWrite: (pin: number, pwm: number) => {
      const clamped = Math.max(0, Math.min(255, Math.round(Number(pwm) || 0)));
      emit({ type: 'analogWrite', pin: Number(pin), value: clamped });
    },
    motorSpeed: (rpm: number) => {
      const clamped = Math.max(-3000, Math.min(3000, Math.round(Number(rpm) || 0)));
      emit({ type: 'motorSpeed', value: clamped });
    },
    Serial: {
      begin: (_baud: number) => {},
      println: (...args: unknown[]) => {
        emit({ type: 'serial', text: args.map((a) => String(a)).join(' ') });
      },
      print: (...args: unknown[]) => {
        emit({ type: 'serial', text: args.map((a) => String(a)).join(' ') });
      }
    },
    __delay: (ms: number) =>
      new Promise<void>((resolve) => {
        const clamped = Math.max(20, Math.min(2500, Math.round(Number(ms) || 100)));
        emit({ type: 'delay', ms: clamped });
        setTimeout(resolve, clamped);
      })
  };

  try {
    const jsBody = normalizeSketchToJs(code);
    // Wrap inside an AsyncFunction so `await __delay(...)` works cleanly; line offset is 2 lines from AsyncFunction header
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
      ...args: string[]
    ) => (...vals: unknown[]) => Promise<void>;

    const fn = new AsyncFunction(
      'HIGH',
      'LOW',
      'INPUT',
      'OUTPUT',
      'pinMode',
      'digitalWrite',
      'analogWrite',
      'motorSpeed',
      'Serial',
      '__delay',
      jsBody
    );

    await fn(
      api.HIGH,
      api.LOW,
      api.INPUT,
      api.OUTPUT,
      api.pinMode,
      api.digitalWrite,
      api.analogWrite,
      api.motorSpeed,
      api.Serial,
      api.__delay
    );

    self.postMessage({ kind: 'done' });
  } catch (err) {
    const e = err instanceof Error ? err : new Error(String(err));
    const formatted = formatFriendlyCodeError(e.message, e.stack ?? '', 2);
    self.postMessage({ kind: 'error', error: formatted });
  }
};
