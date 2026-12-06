import { describe, it, expect } from 'vitest';
import { LESSONS } from '../content/lessons/index.ts';
import type { LessonParamsState } from '../content/lessons/types.ts';
import { createSimulationState, stepSimulation } from '../sim/index.ts';
import { STARTER_TEMPLATES } from './buildMode.ts';
import { buildCircuitSchematic } from './schematicRenderer.ts';

function defaultParams(overrides: Partial<LessonParamsState> = {}): LessonParamsState {
  return {
    voltageV: 9.0,
    resistanceOhms: 330,
    capacitanceUf: 1000,
    wiperPct: 50,
    baseDrivePct: 80,
    dutyCyclePct: 60,
    lightPct: 75,
    servoAngle: 90,
    distanceCm: 25,
    switchClosed: true,
    switchBClosed: true,
    reversePolarity: false,
    triggeredFault: false,
    ...overrides
  };
}

describe('Netlist-Driven 2D Schematic Renderer (src/core/schematicRenderer.ts)', () => {
  it('generates a valid SVG schematic with nodes, orthogonal wires, and symbols for EVERY lesson (1–17)', () => {
    expect(LESSONS.length).toBeGreaterThanOrEqual(17);

    for (const lesson of LESSONS) {
      const params = defaultParams();
      for (const ctrl of lesson.controls) {
        if (ctrl.kind === 'slider') params[ctrl.param] = ctrl.defaultValue;
        else params[ctrl.param] = ctrl.defaultValue;
      }
      const netlist = lesson.buildNetlist(params);
      const sim = stepSimulation(netlist, createSimulationState(), 0.05);
      const doc = buildCircuitSchematic(netlist, sim, { title: lesson.slug });

      expect(doc.valid, `Lesson ${lesson.slug} schematic should be valid`).toBe(true);
      expect(doc.nodes.length, `Lesson ${lesson.slug} should place all components`).toBe(netlist.components.length);
      expect(doc.wires.length, `Lesson ${lesson.slug} should route all wires`).toBe(netlist.wires.length);
      expect(doc.svg).toContain('<svg');
      expect(doc.svg).toContain('</svg>');
      // Every component should have an interactive data-part-id hit group
      for (const comp of netlist.components) {
        expect(doc.svg).toContain(`data-part-id="${comp.id}"`);
      }
      // Every routed wire should be orthogonal (each consecutive segment horizontal or vertical)
      for (const rw of doc.wires) {
        for (let i = 1; i < rw.points.length; i++) {
          const dx = Math.abs(rw.points[i].x - rw.points[i - 1].x);
          const dy = Math.abs(rw.points[i].y - rw.points[i - 1].y);
          expect(dx < 0.01 || dy < 0.01).toBe(true);
        }
      }
    }
  });

  it('animates current dots when flowing and omits animateMotion when reducedMotion is true', () => {
    const lesson = LESSONS[0]; // What is Voltage
    const params = defaultParams({ voltageV: 9.0, switchClosed: true });
    const netlist = lesson.buildNetlist(params);
    const sim = stepSimulation(netlist, createSimulationState(), 0.05);

    const animated = buildCircuitSchematic(netlist, sim, { reducedMotion: false });
    expect(animated.svg).toContain('<animateMotion');
    expect(animated.svg).toContain('sch-current-dot');

    const reduced = buildCircuitSchematic(netlist, sim, { reducedMotion: true });
    expect(reduced.svg).not.toContain('<animateMotion');
  });

  it('renders overload LED smoke and blown fuse states clearly', () => {
    const fuseLesson = LESSONS.find((l) => l.slug === 'motor-overload-fuse')!;
    const pBlown = defaultParams({ resistanceOhms: 80 });
    const netFuse = fuseLesson.buildNetlist(pBlown);
    const simFuse = stepSimulation(netFuse, createSimulationState(), 0.05);
    const fuseDoc = buildCircuitSchematic(netFuse, simFuse);

    expect(fuseDoc.valid).toBe(true);
    expect(fuseDoc.svg).toContain('BLOWN');

    const ohmLesson = LESSONS.find((l) => l.slug === 'ohm-sweet-ohm')!;
    const pOver = defaultParams({ voltageV: 9.0, resistanceOhms: 80 });
    const netOhm = ohmLesson.buildNetlist(pOver);
    const simOhm = stepSimulation(netOhm, createSimulationState(), 0.05);
    const ohmDoc = buildCircuitSchematic(netOhm, simOhm);

    expect(ohmDoc.valid).toBe(true);
    expect(ohmDoc.svg).toContain('OVERLOAD');
  });

  it('generates valid schematics for all Sandbox starter templates and returns a friendly empty message when no netlist exists', () => {
    for (const tpl of STARTER_TEMPLATES) {
      const net = { components: tpl.components, wires: tpl.wires };
      const sim = stepSimulation(net, createSimulationState(), 0.05);
      const doc = buildCircuitSchematic(net, sim, { title: tpl.name });
      expect(doc.valid).toBe(true);
      expect(doc.nodes.length).toBe(tpl.components.length);
    }

    const empty = buildCircuitSchematic(null, null);
    expect(empty.valid).toBe(false);
    expect(empty.emptyMessage).toBeTruthy();
  });
});
