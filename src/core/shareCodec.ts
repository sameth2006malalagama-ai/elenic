// Compressed URL Share-Link Codec for Free Build Sandbox (no backend, pure TypeScript)
// Encodes/decodes SandboxSharePayload into compact URL-safe Base64 (with RLE compression for repeated patterns)
// and validates decoded payloads defensively against tampering or malformed URLs.

import type { ComponentParams, ComponentType, PinRef, WireConnection } from '../sim/types.ts';

export interface ShareableComponent {
  id: string;
  type: ComponentType;
  label: string;
  params: ComponentParams;
}

export interface SandboxSharePayload {
  v: 1;
  name: string;
  components: ShareableComponent[];
  wires: WireConnection[];
}

const VALID_TYPES = new Set<ComponentType>([
  'battery',
  'resistor',
  'led',
  'switch',
  'capacitor',
  'potentiometer',
  'fuse',
  'motor',
  'buzzer',
  'ldr'
]);

/** Compact tuple representation before encoding to keep share URLs short */
interface CompactPayload {
  v: 1;
  n: string;
  c: [string, ComponentType, string, ComponentParams][];
  w: [string, PinRef, PinRef][];
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Lightweight deterministic LZ-style dictionary token substitution + UTF-8 -> Base64URL.
 * Works identically in Node (Vitest) and every browser without async streams or external deps.
 */
const DICT_TOKENS: readonly [string, string][] = [
  ['"resistanceOhms":', '~r'],
  ['"forwardVoltageV":', '~f'],
  ['"maxCurrentMa":', '~m'],
  ['"voltageV":', '~v'],
  ['"fuseRatingMa":', '~u'],
  ['"capacitanceUf":', '~c'],
  ['"wiperRatio":', '~w'],
  ['"closed":true', '~T'],
  ['"closed":false', '~F'],
  ['"battery"', '~B'],
  ['"resistor"', '~R'],
  ['"switch"', '~S'],
  ['"led"', '~L'],
  ['"fuse"', '~U'],
  ['"motor"', '~M'],
  ['"buzzer"', '~Z'],
  ['"anode"', '~a'],
  ['"cathode"', '~k']
];

function compressText(json: string): string {
  let out = json.replace(/~/g, '~~');
  for (const [plain, token] of DICT_TOKENS) {
    out = out.split(plain).join(token);
  }
  return out;
}

function decompressText(encoded: string): string {
  // Replace tokens safely without corrupting escaped ~~
  let out = encoded.replace(/~~/g, '\u0000');
  for (let i = DICT_TOKENS.length - 1; i >= 0; i--) {
    const [plain, token] = DICT_TOKENS[i];
    out = out.split(token).join(plain);
  }
  return out.replace(/\u0000/g, '~');
}

export function encodeSandboxShare(payload: SandboxSharePayload): string {
  const compact: CompactPayload = {
    v: 1,
    n: payload.name.slice(0, 64),
    c: payload.components.map((comp) => [comp.id, comp.type, comp.label, comp.params]),
    w: payload.wires.map((wire) => [wire.id, wire.from, wire.to])
  };
  const compressed = compressText(JSON.stringify(compact));
  const bytes = new TextEncoder().encode(compressed);
  return toBase64Url(bytes);
}

export function decodeSandboxShare(
  token: string
): { ok: true; payload: SandboxSharePayload } | { ok: false; error: string } {
  if (!token || typeof token !== 'string' || token.length > 8192) {
    return { ok: false, error: 'Share link token is empty or too large.' };
  }

  try {
    const bytes = fromBase64Url(token.trim());
    const text = new TextDecoder().decode(bytes);
    const json = decompressText(text);
    const parsed = JSON.parse(json) as Partial<CompactPayload>;

    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.c) || !Array.isArray(parsed.w)) {
      return { ok: false, error: 'Invalid or unsupported Elenic share link version.' };
    }

    const components: ShareableComponent[] = [];
    for (const entry of parsed.c) {
      if (!Array.isArray(entry) || entry.length < 4) {
        return { ok: false, error: 'Malformed component entry in share link.' };
      }
      const [id, type, label, params] = entry;
      if (typeof id !== 'string' || !VALID_TYPES.has(type) || typeof label !== 'string' || !params || typeof params !== 'object') {
        return { ok: false, error: `Unknown or invalid component "${String(type)}" in share link.` };
      }
      components.push({ id, type, label, params: { ...params } });
    }

    const wires: WireConnection[] = [];
    for (const entry of parsed.w) {
      if (!Array.isArray(entry) || entry.length < 3) {
        return { ok: false, error: 'Malformed wire entry in share link.' };
      }
      const [id, from, to] = entry;
      if (typeof id !== 'string' || typeof from !== 'string' || typeof to !== 'string' || !from.includes(':') || !to.includes(':')) {
        return { ok: false, error: 'Invalid wire pin reference in share link.' };
      }
      wires.push({ id, from: from as PinRef, to: to as PinRef });
    }

    return {
      ok: true,
      payload: {
        v: 1,
        name: typeof parsed.n === 'string' && parsed.n.length > 0 ? parsed.n : 'Shared Circuit',
        components,
        wires
      }
    };
  } catch {
    return { ok: false, error: 'Could not decode share link — the URL may be truncated or corrupted.' };
  }
}

export function buildSandboxShareUrl(origin: string, payload: SandboxSharePayload): string {
  const token = encodeSandboxShare(payload);
  return `${origin.replace(/\/$/, '')}/sandbox?s=${token}`;
}

export function extractShareTokenFromSearch(search: string): string | null {
  try {
    const params = new URLSearchParams(search);
    const tok = params.get('s');
    return tok && tok.length > 0 ? tok : null;
  } catch {
    return null;
  }
}
