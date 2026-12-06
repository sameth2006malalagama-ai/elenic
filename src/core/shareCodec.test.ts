import { describe, it, expect } from 'vitest';
import {
  encodeSandboxShare,
  decodeSandboxShare,
  buildSandboxShareUrl,
  extractShareTokenFromSearch,
  type SandboxSharePayload
} from './shareCodec.ts';
import { BuildHistoryManager, GUIDED_MISSIONS, STARTER_TEMPLATES } from './buildMode.ts';

describe('Compressed URL Share-Link Codec (src/core/shareCodec.ts)', () => {
  it('encodes and decodes a full starter template circuit losslessly', () => {
    const tpl = STARTER_TEMPLATES[0];
    const payload: SandboxSharePayload = {
      v: 1,
      name: tpl.name,
      components: tpl.components.map((c) => ({ id: c.id, type: c.type, label: c.label, params: c.params })),
      wires: tpl.wires
    };

    const token = encodeSandboxShare(payload);
    // Compressed URL-safe token (no +, /, or = padding)
    expect(token).not.toMatch(/[+/=]/);
    expect(token.length).toBeLessThan(JSON.stringify(payload).length);

    const decoded = decodeSandboxShare(token);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.payload).toEqual(payload);
    }
  });

  it('preserves tilde characters in component names and builds/extracts full share URLs', () => {
    const payload: SandboxSharePayload = {
      v: 1,
      name: 'My ~Custom~ ~r Circuit',
      components: [
        { id: 'bat1', type: 'battery', label: '9V ~Pack', params: { voltageV: 9 } },
        { id: 'r1', type: 'resistor', label: '330 Ω', params: { resistanceOhms: 330 } }
      ],
      wires: [{ id: 'w1', from: 'bat1:pos', to: 'r1:a' }]
    };

    const fullUrl = buildSandboxShareUrl('https://elenic.vercel.app', payload);
    const parsedUrl = new URL(fullUrl);
    expect(parsedUrl.pathname).toBe('/sandbox');

    const token = extractShareTokenFromSearch(parsedUrl.search);
    expect(token).not.toBeNull();
    const decoded = decodeSandboxShare(token!);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.payload.name).toBe('My ~Custom~ ~r Circuit');
      expect(decoded.payload.components[0].label).toBe('9V ~Pack');
    }
  });

  it('rejects empty, corrupted, or unsupported share tokens cleanly', () => {
    const toB64Url = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
    expect(decodeSandboxShare('').ok).toBe(false);
    expect(decodeSandboxShare('!!!not-valid-base64!!!').ok).toBe(false);
    expect(decodeSandboxShare(toB64Url('{"v":99,"c":[],"w":[]}')).ok).toBe(false);
    expect(
      decodeSandboxShare(
        toB64Url(JSON.stringify({ v: 1, n: 'Bad', c: [['x', 'lasercannon', 'Bad', {}]], w: [] }))
      ).ok
    ).toBe(false);
  });
});

describe('Build Mode Undo/Redo/Reset, Starter Templates & Guided Missions', () => {
  it('provides 3 valid starter project templates that pass simulation validation', () => {
    expect(STARTER_TEMPLATES).toHaveLength(3);
    for (const tpl of STARTER_TEMPLATES) {
      const mgr = new BuildHistoryManager({ components: tpl.components, wires: tpl.wires });
      const res = mgr.evaluate();
      expect(res.valid).toBe(true);
      expect(res.faults).toHaveLength(0);
    }
  });

  it('supports undo, redo, and reset cleanly across wire edits', () => {
    const mgr = new BuildHistoryManager({ components: GUIDED_MISSIONS[0].starterComponents, wires: [] });
    expect(mgr.canUndo()).toBe(false);
    expect(mgr.canRedo()).toBe(false);

    mgr.addWire('bat1:pos', 'r1:a');
    mgr.addWire('r1:b', 'led1:anode');
    expect(mgr.getSnapshot().wires).toHaveLength(2);
    expect(mgr.canUndo()).toBe(true);

    mgr.undo();
    expect(mgr.getSnapshot().wires).toHaveLength(1);
    expect(mgr.canRedo()).toBe(true);

    mgr.redo();
    expect(mgr.getSnapshot().wires).toHaveLength(2);

    mgr.reset();
    expect(mgr.getSnapshot().wires).toHaveLength(0);
  });

  it('checks Guided Mission 1 step-by-step live as wires are placed', () => {
    const m1 = GUIDED_MISSIONS[0];
    const mgr = new BuildHistoryManager({ components: m1.starterComponents, wires: [] });

    expect(m1.steps[0].check(mgr.getSnapshot(), mgr.evaluate())).toBe(false);

    mgr.addWire('bat1:pos', 'r1:a');
    expect(m1.steps[0].check(mgr.getSnapshot(), mgr.evaluate())).toBe(true);
    expect(m1.steps[1].check(mgr.getSnapshot(), mgr.evaluate())).toBe(false);

    mgr.addWire('r1:b', 'led1:anode');
    expect(m1.steps[1].check(mgr.getSnapshot(), mgr.evaluate())).toBe(true);
    expect(m1.steps[2].check(mgr.getSnapshot(), mgr.evaluate())).toBe(false);

    mgr.addWire('led1:cathode', 'bat1:neg');
    expect(m1.steps[2].check(mgr.getSnapshot(), mgr.evaluate())).toBe(true);
  });
});
