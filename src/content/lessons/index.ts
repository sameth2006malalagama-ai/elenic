// Lesson Loader & Registry — Batch 1 of 3 complete (Chapters 1–3, Lessons 1–9)

import type { ChapterId } from '../chapters.ts';
import type { LessonData } from './types.ts';
import { lesson01WhatIsVoltage } from './01-what-is-voltage.ts';
import { lesson02CurrentFlow } from './02-current-flow.ts';
import { lesson03OhmsLaw } from './03-ohm-sweet-ohm.ts';
import { lesson04ProtectingLed } from './04-protecting-the-led.ts';
import { lesson05Capacitor } from './05-capacitor-water-tower.ts';
import { lesson06VoltageDividers } from './06-voltage-dividers.ts';
import { lesson07TransistorSwitch } from './07-transistor-switch.ts';
import { lesson08LogicGates } from './08-logic-gates.ts';
import { lesson09PwmTimers } from './09-pwm-and-timers.ts';

export const LESSONS: readonly LessonData[] = [
  lesson01WhatIsVoltage,
  lesson02CurrentFlow,
  lesson03OhmsLaw,
  lesson04ProtectingLed,
  lesson05Capacitor,
  lesson06VoltageDividers,
  lesson07TransistorSwitch,
  lesson08LogicGates,
  lesson09PwmTimers
].sort((a, b) => a.order - b.order);

export const LESSON_SLUGS: readonly string[] = LESSONS.map((l) => l.slug);

export function getLessonBySlug(slug: string): LessonData | undefined {
  return LESSONS.find((l) => l.slug === slug);
}

export function getLessonById(id: string): LessonData | undefined {
  return LESSONS.find((l) => l.id === id);
}

export function getLessonsByChapter(chapterId: ChapterId): LessonData[] {
  return LESSONS.filter((l) => l.chapter === chapterId);
}
