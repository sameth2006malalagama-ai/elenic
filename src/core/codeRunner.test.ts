import { describe, it, expect } from 'vitest';
import { normalizeSketchToJs, formatFriendlyCodeError, STARTER_SKETCHES } from './codeRunner.ts';

describe('In-Browser Sketch Transpiler & Error Formatter (src/core/codeRunner.ts)', () => {
  it('provides 2 valid starter sketches that normalize cleanly with preserved line counts', () => {
    expect(STARTER_SKETCHES).toHaveLength(2);
    for (const sk of STARTER_SKETCHES) {
      const normalized = normalizeSketchToJs(sk.code);
      expect(normalized.split('\n').length).toBe(sk.code.split('\n').length);
      expect(normalized).toContain('await __delay(');
    }
  });

  it('converts Arduino-style variable declarations into valid JS without shifting line numbers', () => {
    const src = ['int count = 3;', 'float volts = 5.0;', 'delay(250);'].join('\n');
    const js = normalizeSketchToJs(src);
    expect(js).toBe(['let count = 3;', 'let volts = 5.0;', 'await __delay(250);'].join('\n'));
  });

  it('extracts accurate 1-based line numbers and formats friendly error hints', () => {
    const refErr = formatFriendlyCodeError(
      'fooBar is not defined',
      'ReferenceError: fooBar is not defined\n    at eval (eval at <anonymous>:6:3)',
      2
    );
    expect(refErr.line).toBe(4);
    expect(refErr.message).toContain('Check spelling');

    const synErr = formatFriendlyCodeError('Unexpected token ")"', 'SyntaxError\n at <anonymous>:5:10', 2);
    expect(synErr.line).toBe(3);
    expect(synErr.message).toContain('Syntax typo');
  });
});
