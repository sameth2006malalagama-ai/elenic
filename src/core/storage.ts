// Rule 5: Single versioned localStorage object (`elenic_state_v1`), every read/write wrapped in try/catch.
// Supports completed lessons, settings (reducedMotion, lowPowerMode, etc.), language, and JSON export/import.

export const STORAGE_KEY = 'elenic_state_v1';
export const STORAGE_VERSION = 1;

export interface PersistedSettings {
  reducedMotion: boolean;
  lowPowerMode: boolean;
  soundEnabled: boolean;
  show3DLabels: boolean;
  controlsHintDismissed: boolean;
  viewMode: '3d' | 'schematic';
}

export interface PersistedProgress {
  completedLessonIds: string[];
  quizBestFirstTry: Record<string, number>;
  lastLessonSlug: string;
}

export interface ElenicState {
  version: number;
  language: string;
  settings: PersistedSettings;
  progress: PersistedProgress;
}

export function createDefaultState(): ElenicState {
  return {
    version: STORAGE_VERSION,
    language: 'en',
    settings: {
      reducedMotion: false,
      lowPowerMode: false,
      soundEnabled: true,
      show3DLabels: true,
      controlsHintDismissed: false,
      viewMode: '3d'
    },
    progress: {
      completedLessonIds: [],
      quizBestFirstTry: {},
      lastLessonSlug: 'what-is-voltage'
    }
  };
}

let inMemoryFallback: ElenicState = createDefaultState();

function sanitizeState(raw: unknown): ElenicState | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<ElenicState>;
  if (candidate.version !== STORAGE_VERSION) return null;

  const defaults = createDefaultState();
  const completedIds = Array.isArray(candidate.progress?.completedLessonIds)
    ? Array.from(new Set(candidate.progress.completedLessonIds.filter((id): id is string => typeof id === 'string')))
    : [];

  const quizScores: Record<string, number> = {};
  if (candidate.progress?.quizBestFirstTry && typeof candidate.progress.quizBestFirstTry === 'object') {
    for (const [k, v] of Object.entries(candidate.progress.quizBestFirstTry)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        quizScores[k] = v;
      }
    }
  }

  return {
    version: STORAGE_VERSION,
    language: typeof candidate.language === 'string' ? candidate.language : defaults.language,
    settings: {
      reducedMotion: Boolean(candidate.settings?.reducedMotion ?? defaults.settings.reducedMotion),
      lowPowerMode: Boolean(candidate.settings?.lowPowerMode ?? defaults.settings.lowPowerMode),
      soundEnabled: Boolean(candidate.settings?.soundEnabled ?? defaults.settings.soundEnabled),
      show3DLabels: Boolean(candidate.settings?.show3DLabels ?? defaults.settings.show3DLabels),
      controlsHintDismissed: Boolean(candidate.settings?.controlsHintDismissed ?? defaults.settings.controlsHintDismissed),
      viewMode: candidate.settings?.viewMode === 'schematic' ? 'schematic' : '3d'
    },
    progress: {
      completedLessonIds: completedIds,
      quizBestFirstTry: quizScores,
      lastLessonSlug:
        typeof candidate.progress?.lastLessonSlug === 'string' && candidate.progress.lastLessonSlug.length > 0
          ? candidate.progress.lastLessonSlug
          : defaults.progress.lastLessonSlug
    }
  };
}

export function loadState(storage?: Pick<Storage, 'getItem'>): ElenicState {
  const defaults = createDefaultState();
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return cloneState(inMemoryFallback);
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return cloneState(defaults);
    const sanitized = sanitizeState(JSON.parse(raw));
    if (!sanitized) return cloneState(defaults);
    inMemoryFallback = cloneState(sanitized);
    return sanitized;
  } catch {
    return cloneState(inMemoryFallback);
  }
}

export function saveState(state: ElenicState, storage?: Pick<Storage, 'setItem'>): boolean {
  inMemoryFallback = cloneState(state);
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return false;
    store.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function resetState(storage?: Pick<Storage, 'removeItem'>): ElenicState {
  const fresh = createDefaultState();
  inMemoryFallback = cloneState(fresh);
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    store?.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage block errors
  }
  return fresh;
}

export function toggleLessonCompleted(state: ElenicState, lessonId: string): ElenicState {
  const next = cloneState(state);
  const idx = next.progress.completedLessonIds.indexOf(lessonId);
  if (idx >= 0) {
    next.progress.completedLessonIds.splice(idx, 1);
  } else {
    next.progress.completedLessonIds.push(lessonId);
  }
  return next;
}

export function exportStateAsJson(state: ElenicState): string {
  return JSON.stringify(state, null, 2);
}

export function importStateFromJson(jsonText: string): { ok: true; state: ElenicState } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText);
    const sanitized = sanitizeState(parsed);
    if (!sanitized) {
      return { ok: false, error: 'Unsupported version or malformed Elenic progress structure.' };
    }
    return { ok: true, state: sanitized };
  } catch {
    return { ok: false, error: 'File is not valid JSON.' };
  }
}

function cloneState(s: ElenicState): ElenicState {
  return {
    version: s.version,
    language: s.language,
    settings: { ...s.settings },
    progress: {
      completedLessonIds: [...s.progress.completedLessonIds],
      quizBestFirstTry: { ...s.progress.quizBestFirstTry },
      lastLessonSlug: s.progress.lastLessonSlug
    }
  };
}
