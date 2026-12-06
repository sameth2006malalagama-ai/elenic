// Pure TypeScript Find-the-Part Quiz & Take-Apart/Assemble Engines (ZERO Three.js or DOM imports)

export interface QuizTarget {
  partId: string;
  label: string;
  prompt: string;
  hint: string;
}

export interface QuizState {
  targets: readonly QuizTarget[];
  currentIndex: number;
  firstTryScore: number;
  usedHintOnCurrent: boolean;
  wrongAttemptsOnCurrent: number;
  lastFeedback: string;
  lastFeedbackKind: 'idle' | 'correct' | 'wrong';
  completed: boolean;
}

export function createQuizState(targets: readonly QuizTarget[]): QuizState {
  return {
    targets,
    currentIndex: 0,
    firstTryScore: 0,
    usedHintOnCurrent: false,
    wrongAttemptsOnCurrent: 0,
    lastFeedback: '',
    lastFeedbackKind: 'idle',
    completed: targets.length === 0
  };
}

export function requestQuizHint(state: QuizState): QuizState {
  if (state.completed) return state;
  return {
    ...state,
    usedHintOnCurrent: true
  };
}

export function submitQuizAttempt(state: QuizState, clickedPartId: string): QuizState {
  if (state.completed) return state;
  const current = state.targets[state.currentIndex];
  if (!current) return { ...state, completed: true };

  if (clickedPartId === current.partId) {
    const scoredFirstTry = !state.usedHintOnCurrent && state.wrongAttemptsOnCurrent === 0;
    const nextScore = state.firstTryScore + (scoredFirstTry ? 1 : 0);
    const nextIndex = state.currentIndex + 1;
    const done = nextIndex >= state.targets.length;
    return {
      ...state,
      currentIndex: nextIndex,
      firstTryScore: nextScore,
      usedHintOnCurrent: false,
      wrongAttemptsOnCurrent: 0,
      lastFeedback: scoredFirstTry
        ? `✓ Spot on! Found ${current.label} on the first try without a hint (+1 point).`
        : `✓ Correct! Found ${current.label} (no point — hint or retry used).`,
      lastFeedbackKind: 'correct',
      completed: done
    };
  }

  return {
    ...state,
    wrongAttemptsOnCurrent: state.wrongAttemptsOnCurrent + 1,
    lastFeedback: `That's not the ${current.label}. Try clicking another part on the 3D board or use Hint.`,
    lastFeedbackKind: 'wrong'
  };
}

// --- Take-Apart / Assemble Exercise Engine ---

export interface AssemblyPartDef {
  partId: string;
  label: string;
}

export interface AssemblyState {
  parts: readonly AssemblyPartDef[];
  placedIds: string[];
  selectedTrayPartId: string | null;
  lastFeedback: string;
  completed: boolean;
}

export function createAssemblyState(parts: readonly AssemblyPartDef[], startDisassembled = true): AssemblyState {
  const placedIds = startDisassembled ? [] : parts.map((p) => p.partId);
  return {
    parts,
    placedIds,
    selectedTrayPartId: startDisassembled && parts.length > 0 ? parts[0].partId : null,
    lastFeedback: '',
    completed: !startDisassembled && parts.length > 0
  };
}

export function takeApartAll(state: AssemblyState): AssemblyState {
  return {
    ...state,
    placedIds: [],
    selectedTrayPartId: state.parts[0]?.partId ?? null,
    lastFeedback: 'Board disassembled into the tray — drag or select each part onto its glowing footprint!',
    completed: false
  };
}

export function selectTrayPart(state: AssemblyState, partId: string): AssemblyState {
  if (state.placedIds.includes(partId)) return state;
  return {
    ...state,
    selectedTrayPartId: partId,
    lastFeedback: `Selected ${state.parts.find((p) => p.partId === partId)?.label ?? partId} — place it on its matching footprint.`
  };
}

/**
 * Attempts to snap `partId` onto `footprintPartId`.
 * Only snaps when the part matches its own footprint; auto-advances selection to the next tray part.
 */
export function attemptSnapToFootprint(
  state: AssemblyState,
  partId: string,
  footprintPartId: string
): AssemblyState {
  if (state.placedIds.includes(footprintPartId)) return state;

  if (partId !== footprintPartId) {
    const partLabel = state.parts.find((p) => p.partId === partId)?.label ?? partId;
    const fpLabel = state.parts.find((p) => p.partId === footprintPartId)?.label ?? footprintPartId;
    return {
      ...state,
      lastFeedback: `${partLabel} doesn't fit on the ${fpLabel} footprint — try its matching slot!`
    };
  }

  const nextPlaced = [...state.placedIds, partId];
  const remaining = state.parts.filter((p) => !nextPlaced.includes(p.partId));
  const done = remaining.length === 0;
  const partLabel = state.parts.find((p) => p.partId === partId)?.label ?? partId;

  return {
    ...state,
    placedIds: nextPlaced,
    selectedTrayPartId: remaining[0]?.partId ?? null,
    lastFeedback: done
      ? `✓ Snapped ${partLabel}! Assembly complete — all parts seated cleanly on the workbench!`
      : `✓ Snapped ${partLabel} into place!`,
    completed: done
  };
}

export function snapAllParts(state: AssemblyState): AssemblyState {
  return {
    ...state,
    placedIds: state.parts.map((p) => p.partId),
    selectedTrayPartId: null,
    lastFeedback: '✓ All parts snapped onto their footprints!',
    completed: state.parts.length > 0
  };
}
