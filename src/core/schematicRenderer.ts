// Pure TypeScript Netlist-to-SVG 2D Schematic Renderer (ZERO Three.js or DOM imports)
// Built directly from the simulation's CircuitNetlist, analyzeCircuitGraph(), and StepResult
// so the 2D schematic ALWAYS matches the 3D scene and live electrical state.

import { analyzeCircuitGraph, parsePinRef } from '../sim/graph.ts';
import type { CircuitComponent, CircuitNetlist, ComponentSimOutput, StepResult } from '../sim/types.ts';

export type SchematicSymbolKind =
  | 'battery'
  | 'switch'
  | 'resistor'
  | 'capacitor'
  | 'led'
  | 'transistor'
  | 'motor'
  | 'buzzer'
  | 'potentiometer'
  | 'ldr'
  | 'fuse';

export interface PlacedSchematicNode {
  id: string;
  symbol: SchematicSymbolKind;
  label: string;
  valueText: string;
  cx: number;
  cy: number;
  orientation: 'vertical' | 'horizontal';
  pins: Record<string, { x: number; y: number }>;
  state: 'off' | 'active' | 'fault' | 'blown';
}

export interface RoutedSchematicWire {
  id: string;
  from: string;
  to: string;
  pathD: string;
  points: { x: number; y: number }[];
}

export interface SchematicRenderOptions {
  reducedMotion?: boolean;
  highlightedPartId?: string | null;
  title?: string;
}

export interface SchematicDocument {
  valid: boolean;
  emptyMessage?: string;
  viewBox: { width: number; height: number };
  nodes: PlacedSchematicNode[];
  wires: RoutedSchematicWire[];
  junctions: { x: number; y: number }[];
  svg: string;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function resolveSymbolKind(comp: CircuitComponent): SchematicSymbolKind {
  const lbl = comp.label.toLowerCase();
  if (comp.type === 'battery') return 'battery';
  if (comp.type === 'switch') return 'switch';
  if (comp.type === 'capacitor') return 'capacitor';
  if (comp.type === 'led') return 'led';
  if (comp.type === 'motor') return 'motor';
  if (comp.type === 'buzzer') return 'buzzer';
  if (comp.type === 'potentiometer' || lbl.includes('potentiometer') || lbl.includes('wiper')) return 'potentiometer';
  if (comp.type === 'ldr' || lbl.includes('ldr') || lbl.includes('photoresistor')) return 'ldr';
  if (comp.type === 'fuse') return 'fuse';
  if (comp.id === 'q1' || lbl.includes('transistor') || lbl.includes('npn')) return 'transistor';
  return 'resistor';
}

function formatComponentValue(comp: CircuitComponent, symbol: SchematicSymbolKind, out?: ComponentSimOutput): string {
  if (symbol === 'battery') {
    return `${(comp.params.voltageV ?? 9).toFixed(1)} V`;
  }
  if (symbol === 'switch') {
    return comp.params.closed === false ? 'OPEN' : 'CLOSED';
  }
  if (symbol === 'resistor' || symbol === 'ldr' || symbol === 'potentiometer') {
    const r = comp.params.resistanceOhms ?? 330;
    return r >= 1000 ? `${(r / 1000).toFixed(1)} kΩ` : `${Math.round(r)} Ω`;
  }
  if (symbol === 'capacitor') {
    return `${Math.round(comp.params.capacitanceUf ?? 1000)} µF`;
  }
  if (symbol === 'led') {
    const ma = out ? out.currentMa : 0;
    return ma > 0.1 ? `${ma.toFixed(1)} mA` : `${(comp.params.forwardVoltageV ?? 2.0).toFixed(1)} V Vf`;
  }
  if (symbol === 'motor') {
    const rpm = out?.motorRpm ?? 0;
    return rpm > 10 ? `${Math.round(rpm)} RPM` : 'DC Motor';
  }
  if (symbol === 'buzzer') {
    return out && out.currentMa > 0.5 ? 'SOUND ON' : 'Piezo';
  }
  if (symbol === 'fuse') {
    return out?.visualEffect === 'fuse_blow' ? 'BLOWN!' : `${Math.round(comp.params.fuseRatingMa ?? 60)} mA`;
  }
  if (symbol === 'transistor') {
    return out && out.currentMa > 0.5 ? `Ic ${out.currentMa.toFixed(1)} mA` : 'NPN';
  }
  return '';
}

function renderSymbolSvg(node: PlacedSchematicNode, comp: CircuitComponent, out?: ComponentSimOutput): string {
  const { symbol, cx, cy, state } = node;
  const isFault = state === 'fault' || state === 'blown';
  const isActive = state === 'active';
  const stroke = isFault ? '#ff5a3c' : isActive ? '#3fe0c5' : '#f2e4d4';
  const bodyFill = '#241d19';

  switch (symbol) {
    case 'battery':
      return `
        <line x1="${cx}" y1="${cy - 44}" x2="${cx}" y2="${cy - 12}" stroke="${stroke}" stroke-width="2.5" />
        <line x1="${cx - 22}" y1="${cy - 12}" x2="${cx + 22}" y2="${cy - 12}" stroke="#e05a47" stroke-width="3" />
        <line x1="${cx - 11}" y1="${cy + 2}" x2="${cx + 11}" y2="${cy + 2}" stroke="#3d70b2" stroke-width="4.5" />
        <line x1="${cx - 22}" y1="${cy + 14}" x2="${cx + 22}" y2="${cy + 14}" stroke="#e05a47" stroke-width="2.4" />
        <line x1="${cx - 11}" y1="${cy + 26}" x2="${cx + 11}" y2="${cy + 26}" stroke="#3d70b2" stroke-width="4" />
        <line x1="${cx}" y1="${cy + 26}" x2="${cx}" y2="${cy + 44}" stroke="${stroke}" stroke-width="2.5" />
        <text x="${cx - 28}" y="${cy - 14}" class="sch-pol" fill="#e05a47">+</text>
        <text x="${cx - 28}" y="${cy + 30}" class="sch-pol" fill="#3d70b2">−</text>
      `;

    case 'switch': {
      const closed = comp.params.closed !== false;
      const bladeX2 = closed ? cx + 22 : cx + 18;
      const bladeY2 = closed ? cy : cy - 19;
      return `
        <line x1="${cx - 38}" y1="${cy}" x2="${cx - 22}" y2="${cy}" stroke="${stroke}" stroke-width="2.5" />
        <line x1="${cx + 22}" y1="${cy}" x2="${cx + 38}" y2="${cy}" stroke="${stroke}" stroke-width="2.5" />
        <circle cx="${cx - 22}" cy="${cy}" r="4.5" fill="${bodyFill}" stroke="${stroke}" stroke-width="2.5" />
        <circle cx="${cx + 22}" cy="${cy}" r="4.5" fill="${bodyFill}" stroke="${stroke}" stroke-width="2.5" />
        <line x1="${cx - 18}" y1="${cy}" x2="${bladeX2}" y2="${bladeY2}" stroke="${closed ? '#3fe0c5' : '#ff7a3d'}" stroke-width="3.2" stroke-linecap="round" />
      `;
    }

    case 'resistor': {
      const heatGlow = out?.visualEffect === 'heat_glow';
      return `
        ${heatGlow ? `<rect x="${cx - 32}" y="${cy - 18}" width="64" height="36" rx="10" fill="rgba(255,85,0,0.22)" stroke="#ff5500" stroke-width="1.5" />` : ''}
        <path d="M ${cx - 38} ${cy} L ${cx - 26} ${cy} L ${cx - 21} ${cy - 11} L ${cx - 12} ${cy + 11} L ${cx - 3} ${cy - 11} L ${cx + 6} ${cy + 11} L ${cx + 15} ${cy - 11} L ${cx + 22} ${cy + 11} L ${cx + 26} ${cy} L ${cx + 38} ${cy}" fill="none" stroke="${heatGlow ? '#e0451f' : stroke}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" />
      `;
    }

    case 'potentiometer':
      return `
        <path d="M ${cx - 38} ${cy} L ${cx - 26} ${cy} L ${cx - 21} ${cy - 11} L ${cx - 12} ${cy + 11} L ${cx - 3} ${cy - 11} L ${cx + 6} ${cy + 11} L ${cx + 15} ${cy - 11} L ${cx + 22} ${cy + 11} L ${cx + 26} ${cy} L ${cx + 38} ${cy}" fill="none" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round" />
        <line x1="${cx}" y1="${cy - 28}" x2="${cx}" y2="${cy - 12}" stroke="#d98a2b" stroke-width="2.5" />
        <polygon points="${cx - 6},${cy - 16} ${cx + 6},${cy - 16} ${cx},${cy - 8}" fill="#d98a2b" />
      `;

    case 'ldr':
      return `
        <circle cx="${cx}" cy="${cy}" r="24" fill="rgba(244,162,97,0.12)" stroke="#d98a2b" stroke-width="1.6" stroke-dasharray="3 2" />
        <path d="M ${cx - 38} ${cy} L ${cx - 20} ${cy} L ${cx - 15} ${cy - 9} L ${cx - 7} ${cy + 9} L ${cx + 1} ${cy - 9} L ${cx + 9} ${cy + 9} L ${cx + 16} ${cy - 9} L ${cx + 20} ${cy} L ${cx + 38} ${cy}" fill="none" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round" />
        <line x1="${cx - 26}" y1="${cy - 30}" x2="${cx - 14}" y2="${cy - 18}" stroke="#d98a2b" stroke-width="2" />
        <polygon points="${cx - 13},${cy - 17} ${cx - 19},${cy - 19} ${cx - 15},${cy - 23}" fill="#d98a2b" />
        <line x1="${cx - 14}" y1="${cy - 34}" x2="${cx - 2}" y2="${cy - 22}" stroke="#d98a2b" stroke-width="2" />
        <polygon points="${cx - 1},${cy - 21} ${cx - 7},${cy - 23} ${cx - 3},${cy - 27}" fill="#d98a2b" />
      `;

    case 'capacitor': {
      const charge = Math.max(0, Math.min(1, out?.intensity ?? 0));
      return `
        <line x1="${cx - 38}" y1="${cy}" x2="${cx - 7}" y2="${cy}" stroke="${stroke}" stroke-width="2.5" />
        <line x1="${cx - 7}" y1="${cy - 18}" x2="${cx - 7}" y2="${cy + 18}" stroke="${stroke}" stroke-width="3" />
        <path d="M ${cx + 9} ${cy - 18} Q ${cx + 3} ${cy} ${cx + 9} ${cy + 18}" fill="none" stroke="${stroke}" stroke-width="3" />
        <line x1="${cx + 7}" y1="${cy}" x2="${cx + 38}" y2="${cy}" stroke="${stroke}" stroke-width="2.5" />
        <text x="${cx - 20}" y="${cy - 12}" class="sch-pol" fill="#e05a47">+</text>
        ${charge > 0.05 ? `<rect x="${cx - 22}" y="${cy + 21}" width="${Math.round(44 * charge)}" height="4" rx="2" fill="#2a9d8f" />` : ''}
      `;
    }

    case 'led': {
      const bright = Math.max(0, Math.min(1.4, out?.intensity ?? 0));
      const smoking = out?.visualEffect === 'smoke';
      const glowColor = smoking ? '#ff3300' : '#e05a47';
      return `
        ${bright > 0.08 || smoking ? `<circle cx="${cx}" cy="${cy}" r="${smoking ? 28 : 22 + bright * 8}" fill="${glowColor}" opacity="${smoking ? 0.34 : Math.min(0.45, 0.14 + bright * 0.28)}" />` : ''}
        <line x1="${cx - 38}" y1="${cy}" x2="${cx - 14}" y2="${cy}" stroke="${stroke}" stroke-width="2.5" />
        <polygon points="${cx - 14},${cy - 14} ${cx - 14},${cy + 14} ${cx + 12},${cy}" fill="${bright > 0.08 ? glowColor : bodyFill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round" />
        <line x1="${cx + 12}" y1="${cy - 14}" x2="${cx + 12}" y2="${cy + 14}" stroke="${stroke}" stroke-width="3" />
        <line x1="${cx + 12}" y1="${cy}" x2="${cx + 38}" y2="${cy}" stroke="${stroke}" stroke-width="2.5" />
        <line x1="${cx + 2}" y1="${cy - 18}" x2="${cx + 14}" y2="${cy - 28}" stroke="${glowColor}" stroke-width="2" />
        <polygon points="${cx + 16},${cy - 30} ${cx + 10},${cy - 28} ${cx + 14},${cy - 24}" fill="${glowColor}" />
        <line x1="${cx + 12}" y1="${cy - 12}" x2="${cx + 24}" y2="${cy - 22}" stroke="${glowColor}" stroke-width="2" />
        <polygon points="${cx + 26},${cy - 24} ${cx + 20},${cy - 22} ${cx + 24},${cy - 18}" fill="${glowColor}" />
        ${smoking ? `<text x="${cx}" y="${cy - 28}" text-anchor="middle" class="sch-fault-badge">OVERLOAD</text>` : ''}
      `;
    }

    case 'transistor':
      return `
        <circle cx="${cx}" cy="${cy}" r="22" fill="${isActive ? 'rgba(63,224,197,0.16)' : bodyFill}" stroke="${stroke}" stroke-width="2.2" />
        <line x1="${cx - 38}" y1="${cy}" x2="${cx - 10}" y2="${cy}" stroke="${stroke}" stroke-width="2.4" />
        <line x1="${cx - 10}" y1="${cy - 12}" x2="${cx - 10}" y2="${cy + 12}" stroke="${stroke}" stroke-width="3.2" />
        <line x1="${cx - 10}" y1="${cy - 6}" x2="${cx + 10}" y2="${cy - 16}" stroke="${stroke}" stroke-width="2.4" />
        <line x1="${cx + 10}" y1="${cy - 16}" x2="${cx + 10}" y2="${cy - 22}" stroke="${stroke}" stroke-width="2.4" />
        <line x1="${cx - 10}" y1="${cy + 6}" x2="${cx + 10}" y2="${cy + 16}" stroke="${stroke}" stroke-width="2.4" />
        <polygon points="${cx + 10},${cy + 16} ${cx + 3},${cy + 16} ${cx + 6},${cy + 10}" fill="${stroke}" />
        <line x1="${cx + 10}" y1="${cy}" x2="${cx + 38}" y2="${cy}" stroke="${stroke}" stroke-width="2.4" />
      `;

    case 'motor': {
      const spinning = (out?.motorRpm ?? 0) > 10;
      return `
        <line x1="${cx - 38}" y1="${cy}" x2="${cx - 22}" y2="${cy}" stroke="${stroke}" stroke-width="2.5" />
        <circle cx="${cx}" cy="${cy}" r="22" fill="${spinning ? 'rgba(100,223,223,0.16)' : bodyFill}" stroke="${spinning ? '#64dfdf' : stroke}" stroke-width="2.6" />
        <text x="${cx}" y="${cy + 6}" text-anchor="middle" class="sch-motor-m" fill="${spinning ? '#7ff3df' : stroke}">M</text>
        <line x1="${cx + 22}" y1="${cy}" x2="${cx + 38}" y2="${cy}" stroke="${stroke}" stroke-width="2.5" />
      `;
    }

    case 'buzzer': {
      const sounding = (out?.currentMa ?? 0) > 0.5;
      return `
        <line x1="${cx - 38}" y1="${cy}" x2="${cx - 16}" y2="${cy}" stroke="${stroke}" stroke-width="2.5" />
        <path d="M ${cx - 16} ${cy + 8} A 16 16 0 0 1 ${cx + 16} ${cy + 8} Z" fill="${sounding ? 'rgba(63,224,197,0.22)' : bodyFill}" stroke="${stroke}" stroke-width="2.5" />
        <line x1="${cx + 16}" y1="${cy}" x2="${cx + 38}" y2="${cy}" stroke="${stroke}" stroke-width="2.5" />
        ${sounding ? `<path d="M ${cx - 10} ${cy - 14} Q ${cx} ${cy - 24} ${cx + 10} ${cy - 14}" fill="none" stroke="#64dfdf" stroke-width="2" />` : ''}
      `;
    }

    case 'fuse': {
      const blown = out?.visualEffect === 'fuse_blow';
      return `
        <line x1="${cx - 38}" y1="${cy}" x2="${cx - 22}" y2="${cy}" stroke="${stroke}" stroke-width="2.5" />
        <rect x="${cx - 22}" y="${cy - 10}" width="44" height="20" rx="3" fill="${blown ? 'rgba(255,90,60,0.2)' : bodyFill}" stroke="${blown ? '#ff5a3c' : stroke}" stroke-width="2.4" />
        ${
          blown
            ? `<line x1="${cx - 22}" y1="${cy}" x2="${cx - 6}" y2="${cy - 4}" stroke="#d62828" stroke-width="2.2" />
               <line x1="${cx + 6}" y1="${cy + 4}" x2="${cx + 22}" y2="${cy}" stroke="#d62828" stroke-width="2.2" />
               <text x="${cx}" y="${cy - 16}" text-anchor="middle" class="sch-fault-badge">BLOWN</text>`
            : `<path d="M ${cx - 22} ${cy} Q ${cx - 11} ${cy - 8} ${cx} ${cy} T ${cx + 22} ${cy}" fill="none" stroke="${stroke}" stroke-width="2.2" />`
        }
        <line x1="${cx + 22}" y1="${cy}" x2="${cx + 38}" y2="${cy}" stroke="${stroke}" stroke-width="2.5" />
      `;
    }
  }
}

/**
 * Generates an orthogonal, loop-ordered 2D schematic SVG directly from the simulation's CircuitNetlist & StepResult.
 */
export function buildCircuitSchematic(
  netlist: CircuitNetlist | null,
  simResult: StepResult | null,
  opts: SchematicRenderOptions = {}
): SchematicDocument {
  const width = 640;
  const height = 390;

  if (!netlist || netlist.components.length === 0) {
    return {
      valid: false,
      emptyMessage: 'No schematic is available for this view yet — open a lesson or add components in the Sandbox.',
      viewBox: { width, height },
      nodes: [],
      wires: [],
      junctions: [],
      svg: ''
    };
  }

  const graph = analyzeCircuitGraph(netlist);
  const battery = graph.battery ?? netlist.components[0];

  // Order non-battery components along the active loop first, then append any remaining parts
  const orderedOthers: CircuitComponent[] = [];
  const seen = new Set<string>([battery.id]);
  for (const c of graph.loopComponents) {
    if (!seen.has(c.id)) {
      seen.add(c.id);
      orderedOthers.push(c);
    }
  }
  for (const c of netlist.components) {
    if (!seen.has(c.id)) {
      seen.add(c.id);
      orderedOthers.push(c);
    }
  }

  const nodes: PlacedSchematicNode[] = [];
  const nodeMap = new Map<string, PlacedSchematicNode>();

  // Place Battery vertically on the left rail
  const batX = 96;
  const batY = 195;
  const batSym = resolveSymbolKind(battery);
  const batOut = simResult?.components[battery.id];
  const batNode: PlacedSchematicNode = {
    id: battery.id,
    symbol: batSym,
    label: battery.label,
    valueText: formatComponentValue(battery, batSym, batOut),
    cx: batX,
    cy: batY,
    orientation: 'vertical',
    pins: {
      [battery.pins[0] ?? 'pos']: { x: batX, y: batY - 44 },
      [battery.pins[1] ?? 'neg']: { x: batX, y: batY + 44 }
    },
    state: graph.isShortCircuit ? 'fault' : simResult && simResult.totalCurrentMa > 0.15 ? 'active' : 'off'
  };
  nodes.push(batNode);
  nodeMap.set(batNode.id, batNode);

  // Split other components cleanly across top rail (left-to-right) and bottom return rail (right-to-left)
  const topCount = orderedOthers.length <= 3 ? orderedOthers.length : Math.ceil(orderedOthers.length / 2);
  const topList = orderedOthers.slice(0, topCount);
  const bottomList = orderedOthers.slice(topCount);

  const railLeft = 175;
  const railRight = 555;
  const topY = 96;
  const bottomY = 294;

  const placeHorizontalRow = (list: CircuitComponent[], y: number, reverse: boolean) => {
    const n = list.length;
    if (n === 0) return;
    list.forEach((comp, i) => {
      const frac = (i + 0.5) / n;
      const cx = reverse ? railRight - frac * (railRight - railLeft) : railLeft + frac * (railRight - railLeft);
      const sym = resolveSymbolKind(comp);
      const out = simResult?.components[comp.id];
      const state: PlacedSchematicNode['state'] =
        out?.visualEffect === 'fuse_blow'
          ? 'blown'
          : out?.visualEffect === 'smoke' || out?.visualEffect === 'heat_glow'
          ? 'fault'
          : out && (out.currentMa > 0.15 || out.intensity > 0.1)
          ? 'active'
          : 'off';

      const p0 = comp.pins[0] ?? 'a';
      const p1 = comp.pins[1] ?? 'b';
      const pLeft = { x: cx - 38, y };
      const pRight = { x: cx + 38, y };
      const pins: Record<string, { x: number; y: number }> = reverse
        ? { [p0]: pRight, [p1]: pLeft }
        : { [p0]: pLeft, [p1]: pRight };
      if (comp.pins[2]) {
        pins[comp.pins[2]] = { x: cx, y: y - 28 };
      }

      const node: PlacedSchematicNode = {
        id: comp.id,
        symbol: sym,
        label: comp.label,
        valueText: formatComponentValue(comp, sym, out),
        cx,
        cy: y,
        orientation: 'horizontal',
        pins,
        state
      };
      nodes.push(node);
      nodeMap.set(node.id, node);
    });
  };

  placeHorizontalRow(topList, topY, false);
  placeHorizontalRow(bottomList, bottomY, true);

  // Route every wire orthogonally (right-angle Manhattan paths) and track pin degrees for junction dots
  const routedWires: RoutedSchematicWire[] = [];
  const pinDegree = new Map<string, { x: number; y: number; count: number }>();

  const bumpPin = (pt: { x: number; y: number }) => {
    const key = `${Math.round(pt.x)},${Math.round(pt.y)}`;
    const prev = pinDegree.get(key);
    if (prev) prev.count += 1;
    else pinDegree.set(key, { x: pt.x, y: pt.y, count: 1 });
  };

  for (const w of netlist.wires) {
    const fromParsed = parsePinRef(w.from);
    const toParsed = parsePinRef(w.to);
    const nA = nodeMap.get(fromParsed.componentId);
    const nB = nodeMap.get(toParsed.componentId);
    if (!nA || !nB) continue;

    const ptA = nA.pins[fromParsed.pinName] ?? Object.values(nA.pins)[0];
    const ptB = nB.pins[toParsed.pinName] ?? Object.values(nB.pins)[0];
    if (!ptA || !ptB) continue;

    bumpPin(ptA);
    bumpPin(ptB);

    const pts: { x: number; y: number }[] = [ptA];
    if (Math.abs(ptA.y - ptB.y) < 2) {
      // Same horizontal rail
      pts.push(ptB);
    } else if (nA.orientation === 'vertical') {
      // Leaving battery (+) or (-) vertically, turn cleanly onto the target rail
      pts.push({ x: ptA.x, y: ptB.y }, ptB);
    } else if (nB.orientation === 'vertical') {
      // Returning from top/bottom rail into battery (-) or (+)
      if (Math.abs(ptA.y - topY) < 4 && ptB.y > batY) {
        // Rightmost component on top rail returning all the way around right side & bottom rail to battery (-)
        pts.push({ x: railRight + 32, y: ptA.y }, { x: railRight + 32, y: bottomY }, { x: ptB.x, y: bottomY }, ptB);
      } else {
        pts.push({ x: ptB.x, y: ptA.y }, ptB);
      }
    } else {
      // Top rail wrapping cleanly down right edge to bottom rail
      const bendX = Math.max(ptA.x, ptB.x) + 32;
      pts.push({ x: bendX, y: ptA.y }, { x: bendX, y: ptB.y }, ptB);
    }

    const pathD = pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    routedWires.push({ id: w.id, from: w.from, to: w.to, pathD, points: pts });
  }

  // Junction dots where ≥ 2 wires meet at a shared node/pin (or on corners connecting rails)
  const junctions: { x: number; y: number }[] = [];
  pinDegree.forEach((entry) => {
    if (entry.count >= 2) {
      junctions.push({ x: entry.x, y: entry.y });
    }
  });
  // Also add clean solder-node dots at the outer loop corners if wires bend there
  routedWires.forEach((rw) => {
    if (rw.points.length >= 3) {
      for (let i = 1; i < rw.points.length - 1; i++) {
        const pt = rw.points[i];
        const exists = junctions.some((j) => Math.hypot(j.x - pt.x, j.y - pt.y) < 4);
        if (!exists) junctions.push({ x: pt.x, y: pt.y });
      }
    }
  });

  const currentMa = simResult?.valid ? Math.max(0, simResult.totalCurrentMa) : 0;
  const flowing = currentMa > 0.15;
  const durSec = Math.max(0.55, Math.min(3.6, 28 / Math.max(4, currentMa)));

  const wiresSvg = routedWires
    .map((rw) => {
      const wireStroke = graph.isShortCircuit ? '#ff5a3c' : flowing ? '#3fe0c5' : '#8a7c6e';
      const animDots =
        flowing && !opts.reducedMotion
          ? [0, 0.33, 0.66]
              .map(
                (offset) => `
            <circle r="4.2" class="sch-current-dot">
              <animateMotion dur="${durSec.toFixed(2)}s" begin="-${(offset * durSec).toFixed(2)}s" repeatCount="indefinite" path="${rw.pathD}" />
            </circle>`
              )
              .join('')
          : '';
      return `
        <path d="${rw.pathD}" fill="none" stroke="${wireStroke}" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round" class="sch-wire" />
        ${animDots}
      `;
    })
    .join('');

  const junctionsSvg = junctions
    .map((j) => `<circle cx="${j.x.toFixed(1)}" cy="${j.y.toFixed(1)}" r="4.2" class="sch-junction" />`)
    .join('');

  const compMap = new Map(netlist.components.map((c) => [c.id, c]));
  const nodesSvg = nodes
    .map((node) => {
      const comp = compMap.get(node.id)!;
      const out = simResult?.components[node.id];
      const isHighlighted = opts.highlightedPartId === node.id;
      const labelY = node.orientation === 'vertical' ? node.cy - 56 : node.cy - 30;
      const valY = node.orientation === 'vertical' ? node.cy + 62 : node.cy + 36;
      return `
        <g class="sch-part ${isHighlighted ? 'highlighted' : ''} state-${node.state}" data-part-id="${escapeXml(node.id)}" tabindex="0" role="button" aria-label="${escapeXml(node.label)} ${escapeXml(node.valueText)}">
          <rect x="${(node.cx - 42).toFixed(1)}" y="${(node.cy - 42).toFixed(1)}" width="84" height="84" rx="12" class="sch-hit-box" />
          ${renderSymbolSvg(node, comp, out)}
          <text x="${node.cx.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" class="sch-label">${escapeXml(node.label)}</text>
          <text x="${node.cx.toFixed(1)}" y="${valY.toFixed(1)}" text-anchor="middle" class="sch-value">${escapeXml(node.valueText)}</text>
        </g>
      `;
    })
    .join('');

  const titleText = opts.title ? escapeXml(opts.title) : '2D Circuit Schematic';
  const statusBanner =
    simResult && simResult.faults.length > 0
      ? `<text x="${width / 2}" y="${height - 14}" text-anchor="middle" class="sch-fault-footer">⚠ ${escapeXml(simResult.faults[0].message)}</text>`
      : flowing
      ? `<text x="${width / 2}" y="${height - 14}" text-anchor="middle" class="sch-status-footer">Live Current: ${currentMa.toFixed(1)} mA • Supply: ${simResult!.supplyVoltageV.toFixed(1)} V</text>`
      : `<text x="${width / 2}" y="${height - 14}" text-anchor="middle" class="sch-status-footer">0.0 mA flowing — close switches or complete wiring loop</text>`;

  const svg = `
    <svg class="schematic-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${titleText}">
      <defs>
        <pattern id="sch-grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(255,214,170,0.07)" stroke-width="1" />
        </pattern>
      </defs>
      <rect x="0" y="0" width="${width}" height="${height}" fill="url(#sch-grid)" rx="14" />
      <g class="sch-wires-layer">${wiresSvg}</g>
      <g class="sch-junctions-layer">${junctionsSvg}</g>
      <g class="sch-parts-layer">${nodesSvg}</g>
      ${statusBanner}
    </svg>
  `.trim();

  return {
    valid: true,
    viewBox: { width, height },
    nodes,
    wires: routedWires,
    junctions,
    svg
  };
}
