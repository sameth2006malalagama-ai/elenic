import { describe, it, expect } from 'vitest';
import {
  createQuizState,
  requestQuizHint,
  submitQuizAttempt,
  createAssemblyState,
  takeApartAll,
  selectTrayPart,
  attemptSnapToFootprint,
  snapAllParts,
  type QuizTarget,
  type AssemblyPartDef
} from './practiceModes.ts';

const SAMPLE_TARGETS: QuizTarget[] = [
  { partId: 'bat1', label: 'DC Battery', prompt: 'Click the DC Battery.', hint: 'Left side teal block.' },
  { partId: 'r1', label: 'Series Resistor', prompt: 'Click the Series Resistor.', hint: 'Tan cylinder with color bands.' },
  { partId: 'led1', label: '5mm LED', prompt: 'Click the 5mm LED.', hint: 'Glowing dome on the right.' }
];

const SAMPLE_PARTS: AssemblyPartDef[] = [
  { partId: 'bat1', label: 'DC Battery' },
  { partId: 'r1', label: 'Series Resistor' },
  { partId: 'led1', label: '5mm LED' }
];

describe('Find-the-Part Quiz Engine (src/core/practiceModes.ts)', () => {
  it('awards points ONLY for first-try answers without a hint', () => {
    let q = createQuizState(SAMPLE_TARGETS);

    // Q1: First-try no-hint -> +1 point
    q = submitQuizAttempt(q, 'bat1');
    expect(q.firstTryScore).toBe(1);
    expect(q.currentIndex).toBe(1);

    // Q2: Use hint then answer -> 0 points
    q = requestQuizHint(q);
    expect(q.usedHintOnCurrent).toBe(true);
    q = submitQuizAttempt(q, 'r1');
    expect(q.firstTryScore).toBe(1);
    expect(q.currentIndex).toBe(2);

    // Q3: Wrong attempt first, then correct -> 0 points, quiz completes
    q = submitQuizAttempt(q, 'bat1');
    expect(q.wrongAttemptsOnCurrent).toBe(1);
    expect(q.lastFeedbackKind).toBe('wrong');

    q = submitQuizAttempt(q, 'led1');
    expect(q.firstTryScore).toBe(1);
    expect(q.completed).toBe(true);
  });

  it('scores full marks when every part is clicked on first try without hints', () => {
    let q = createQuizState(SAMPLE_TARGETS);
    q = submitQuizAttempt(q, 'bat1');
    q = submitQuizAttempt(q, 'r1');
    q = submitQuizAttempt(q, 'led1');
    expect(q.firstTryScore).toBe(3);
    expect(q.completed).toBe(true);
  });
});

describe('Take-Apart / Assemble Engine (src/core/practiceModes.ts)', () => {
  it('rejects mismatched part-to-footprint drops and snaps matching parts cleanly', () => {
    let a = createAssemblyState(SAMPLE_PARTS, true);
    expect(a.placedIds).toEqual([]);
    expect(a.completed).toBe(false);

    // Mismatched drop
    a = attemptSnapToFootprint(a, 'bat1', 'led1');
    expect(a.placedIds).toEqual([]);
    expect(a.lastFeedback).toContain("doesn't fit");

    // Matching drops
    a = attemptSnapToFootprint(a, 'bat1', 'bat1');
    expect(a.placedIds).toEqual(['bat1']);
    expect(a.selectedTrayPartId).toBe('r1');

    a = selectTrayPart(a, 'led1');
    expect(a.selectedTrayPartId).toBe('led1');

    a = attemptSnapToFootprint(a, 'led1', 'led1');
    a = attemptSnapToFootprint(a, 'r1', 'r1');
    expect(a.completed).toBe(true);
    expect(a.placedIds).toHaveLength(3);

    // Take apart resets back to empty tray
    a = takeApartAll(a);
    expect(a.placedIds).toEqual([]);
    expect(a.completed).toBe(false);

    // Snap all finishes immediately
    a = snapAllParts(a);
    expect(a.completed).toBe(true);
  });
});
