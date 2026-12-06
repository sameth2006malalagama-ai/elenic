import { describe, it, expect } from 'vitest';
import {
  createDefaultState,
  loadState,
  saveState,
  resetState,
  toggleLessonCompleted,
  exportStateAsJson,
  importStateFromJson,
  STORAGE_KEY
} from './storage.ts';
import { parseRoute, buildUrl } from './router.ts';
import { setLocale, t } from '../i18n/index.ts';
import { LESSON_SLUGS } from '../content/lessons/index.ts';

describe('Versioned Progress Store (src/core/storage.ts)', () => {
  it('falls back cleanly when localStorage is blocked or throws', () => {
    const throwingStorage = {
      getItem: () => {
        throw new Error('SecurityError: storage blocked');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      }
    };
    let state = createDefaultState();
    state = toggleLessonCompleted(state, 'lesson-01');
    expect(saveState(state, throwingStorage)).toBe(false);

    const recovered = loadState(throwingStorage);
    expect(recovered.progress.completedLessonIds).toContain('lesson-01');
  });

  it('round-trips versioned state including lowPowerMode and language', () => {
    const backing = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => backing.get(k) ?? null,
      setItem: (k: string, v: string) => {
        backing.set(k, v);
      },
      removeItem: (k: string) => {
        backing.delete(k);
      }
    };

    let state = createDefaultState();
    state.language = 'si';
    state.settings.reducedMotion = true;
    state.settings.lowPowerMode = true;
    state = toggleLessonCompleted(state, 'lesson-01');
    state = toggleLessonCompleted(state, 'lesson-02');

    expect(saveState(state, mockStorage)).toBe(true);
    expect(backing.has(STORAGE_KEY)).toBe(true);

    const loaded = loadState(mockStorage);
    expect(loaded.version).toBe(1);
    expect(loaded.language).toBe('si');
    expect(loaded.settings.reducedMotion).toBe(true);
    expect(loaded.settings.lowPowerMode).toBe(true);
    expect(loaded.progress.completedLessonIds).toEqual(['lesson-01', 'lesson-02']);

    const afterReset = resetState(mockStorage);
    expect(afterReset.progress.completedLessonIds).toEqual([]);
    expect(backing.has(STORAGE_KEY)).toBe(false);
  });

  it('toggles lesson completion idempotently (add then remove)', () => {
    let state = createDefaultState();
    state = toggleLessonCompleted(state, 'lesson-01');
    expect(state.progress.completedLessonIds).toEqual(['lesson-01']);
    state = toggleLessonCompleted(state, 'lesson-01');
    expect(state.progress.completedLessonIds).toEqual([]);
  });

  it('exports and imports progress cleanly as JSON and rejects invalid JSON', () => {
    let state = createDefaultState();
    state = toggleLessonCompleted(state, 'lesson-02');
    state.settings.lowPowerMode = true;

    const json = exportStateAsJson(state);
    const okResult = importStateFromJson(json);
    expect(okResult.ok).toBe(true);
    if (okResult.ok) {
      expect(okResult.state.progress.completedLessonIds).toEqual(['lesson-02']);
      expect(okResult.state.settings.lowPowerMode).toBe(true);
    }

    const badJson = importStateFromJson('{ broken json');
    expect(badJson.ok).toBe(false);

    const wrongVersion = importStateFromJson(JSON.stringify({ version: 999 }));
    expect(wrongVersion.ok).toBe(false);
  });
});

describe('Deep-Link Lesson Router (src/core/router.ts)', () => {
  it('parses deep-linked lesson slugs and #section hashes', () => {
    const r1 = parseRoute('/what-is-voltage', '#maths', LESSON_SLUGS);
    expect(r1).toEqual({ page: 'lesson', lessonSlug: 'what-is-voltage', section: 'maths' });
    expect(buildUrl(r1)).toBe('/what-is-voltage#maths');

    const r2 = parseRoute('/current-flow', '#parts', LESSON_SLUGS);
    expect(r2).toEqual({ page: 'lesson', lessonSlug: 'current-flow', section: 'parts' });
    expect(buildUrl(r2)).toBe('/current-flow#parts');
  });

  it('parses top-level routes including /settings and falls back invalid hashes to overview', () => {
    const rSettings = parseRoute('/settings', '#unknown', LESSON_SLUGS);
    expect(rSettings.page).toBe('settings');
    expect(rSettings.section).toBe('overview');
    expect(buildUrl(rSettings)).toBe('/settings');

    const rFallback = parseRoute('/does-not-exist', '', LESSON_SLUGS);
    expect(rFallback.page).toBe('not-found');
    expect(buildUrl(rFallback)).toBe('/404');
  });
});

describe('i18n Translation Loader & English Fallback (src/i18n)', () => {
  it('translates Lessons 1–3 in Sinhala/Tamil and falls back to English for untranslated keys', () => {
    setLocale('si');
    expect(t('nav.lessons')).toBe('පාඩම්');
    expect(t('lessons.whatIsVoltage.title')).toContain('වෝල්ටීයතාව');
    expect(t('lessons.ohmsLaw.title')).toContain('ඕම්ගේ නියමය');
    // Untranslated key falls back to English
    expect(t('fallback.noWebglTitle')).toBe('WebGL 3D Stage Unavailable');

    setLocale('ta');
    expect(t('nav.lessons')).toBe('பாடங்கள்');
    expect(t('lessons.currentFlow.title')).toContain('மின்னோட்டம்');
    expect(t('lessons.ohmsLaw.title')).toContain('ஓமின் விதி');
    expect(t('fallback.noWebglTitle')).toBe('WebGL 3D Stage Unavailable');

    setLocale('en');
  });
});
