// Web Worker Sandbox Host Controller — enforces hard execution timeout so infinite loops NEVER freeze the page

import type { FriendlyCodeError, HardwareCommand } from './codeRunner.ts';

export interface SketchHostCallbacks {
  onCommand: (cmd: HardwareCommand) => void;
  onError: (err: FriendlyCodeError) => void;
  onDone: () => void;
}

export class SandboxSketchHost {
  private worker: Worker | null = null;
  private timeoutId: number | null = null;

  public isRunning(): boolean {
    return this.worker !== null;
  }

  public run(code: string, callbacks: SketchHostCallbacks, timeoutMs = 6000): void {
    this.stop();

    const worker = new Worker(new URL('./sketchWorker.ts', import.meta.url), { type: 'module' });
    this.worker = worker;

    // Hard timeout guard against synchronous `while (true) {}` infinite loops
    this.timeoutId = window.setTimeout(() => {
      if (this.worker === worker) {
        this.stop();
        callbacks.onError({
          line: null,
          message: `Execution stopped after ${timeoutMs / 1000}s time limit — check for an infinite loop (e.g. while(true) without exit).`
        });
      }
    }, timeoutMs);

    worker.onmessage = (e: MessageEvent) => {
      if (this.worker !== worker) return;
      const data = e.data;
      if (data.kind === 'command') {
        callbacks.onCommand(data.command as HardwareCommand);
      } else if (data.kind === 'error') {
        this.stop();
        callbacks.onError(data.error as FriendlyCodeError);
      } else if (data.kind === 'done') {
        this.stop();
        callbacks.onDone();
      }
    };

    worker.onerror = (evt: ErrorEvent) => {
      if (this.worker !== worker) return;
      this.stop();
      callbacks.onError({
        line: evt.lineno > 0 ? evt.lineno : null,
        message: evt.message || 'Sketch crashed inside worker.'
      });
    };

    worker.postMessage({ code, maxCommands: 400 });
  }

  public stop(): void {
    if (this.timeoutId !== null) {
      window.clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}
