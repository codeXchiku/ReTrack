/**
 * Pure form logic for CardEditorScreen.
 * No React Native or database imports.
 */

import type { Card } from './types';
import {
  type CardValidationError,
  isDuplicate,
  validateCard,
} from './validateCard';

export type CardEditorMode = 'create' | 'edit';

export interface CardEditorFormState {
  mode: CardEditorMode;
  cardId: string | null;
  front: string;
  back: string;
  subjectId: string | null;
  initialFront: string;
  initialBack: string;
  initialSubjectId: string | null;
}

export interface CardEditorErrors {
  front?: string;
  back?: string;
  subject?: string;
}

export interface CardEditorValidationResult {
  valid: boolean;
  errors: CardEditorErrors;
  trimmedFront: string;
  trimmedBack: string;
}

const VALIDATION_MESSAGES: Record<CardValidationError, string> = {
  front_empty: 'Front cannot be empty.',
  front_too_long: 'Front must be 500 characters or fewer.',
  back_empty: 'Back cannot be empty.',
  back_too_long: 'Back must be 500 characters or fewer.',
};

/**
 * Resolves the default subject ID for create mode in priority order:
 * 1) `paramSubjectId` (if still valid)
 * 2) `lastSubjectId` (if still valid)
 * 3) first available subject ID, or `null` when none exist
 */
export function resolveDefaultSubjectId(input: {
  paramSubjectId?: string;
  lastSubjectId?: string | null;
  availableSubjectIds: readonly string[];
}): string | null {
  const { paramSubjectId, lastSubjectId, availableSubjectIds } = input;
  if (availableSubjectIds.length === 0) {
    return null;
  }

  if (paramSubjectId && availableSubjectIds.includes(paramSubjectId)) {
    return paramSubjectId;
  }
  if (lastSubjectId && availableSubjectIds.includes(lastSubjectId)) {
    return lastSubjectId;
  }
  return availableSubjectIds[0] ?? null;
}

/**
 * Builds the initial CardEditorFormState for create or edit mode.
 */
export function createInitialFormState(
  input:
    | {
        mode: 'create';
        paramSubjectId?: string;
        lastSubjectId?: string | null;
        availableSubjectIds: readonly string[];
      }
    | {
        mode: 'edit';
        card: Pick<Card, 'id' | 'front' | 'back' | 'subjectId'>;
      },
): CardEditorFormState {
  if (input.mode === 'edit') {
    return {
      mode: 'edit',
      cardId: input.card.id,
      front: input.card.front,
      back: input.card.back,
      subjectId: input.card.subjectId,
      initialFront: input.card.front,
      initialBack: input.card.back,
      initialSubjectId: input.card.subjectId,
    };
  }

  const defaultSubjectId = resolveDefaultSubjectId({
    paramSubjectId: input.paramSubjectId,
    lastSubjectId: input.lastSubjectId,
    availableSubjectIds: input.availableSubjectIds,
  });

  return {
    mode: 'create',
    cardId: null,
    front: '',
    back: '',
    subjectId: defaultSubjectId,
    initialFront: '',
    initialBack: '',
    initialSubjectId: defaultSubjectId,
  };
}

/**
 * Validates front, back, and subjectId using `validateCard` rules.
 */
export function validateCardEditorForm(
  state: Pick<CardEditorFormState, 'front' | 'back' | 'subjectId'>,
): CardEditorValidationResult {
  const errors: CardEditorErrors = {};

  const frontResult = validateCard({ front: state.front, back: 'ok' });
  const backResult = validateCard({ front: 'ok', back: state.back });

  if (!frontResult.ok) {
    errors.front = VALIDATION_MESSAGES[frontResult.error];
  }
  if (!backResult.ok) {
    errors.back = VALIDATION_MESSAGES[backResult.error];
  }
  if (!state.subjectId) {
    errors.subject = 'Please select a subject.';
  }

  const valid =
    frontResult.ok && backResult.ok && Boolean(state.subjectId);

  return {
    valid,
    errors,
    trimmedFront: frontResult.ok ? frontResult.value.front : state.front.trim(),
    trimmedBack: backResult.ok ? backResult.value.back : state.back.trim(),
  };
}

/**
 * Returns true when the editor holds unsaved changes compared to initial values.
 */
export function isCardEditorDirty(
  state: Pick<
    CardEditorFormState,
    | 'mode'
    | 'front'
    | 'back'
    | 'subjectId'
    | 'initialFront'
    | 'initialBack'
    | 'initialSubjectId'
  >,
): boolean {
  if (state.mode === 'create') {
    return (
      state.front !== state.initialFront || state.back !== state.initialBack
    );
  }
  return (
    state.front !== state.initialFront ||
    state.back !== state.initialBack ||
    state.subjectId !== state.initialSubjectId
  );
}

/**
 * Resets text inputs after "Save & next" while preserving the selected subject.
 */
export function resetAfterSaveAndNext(
  state: CardEditorFormState,
): CardEditorFormState {
  return {
    ...state,
    mode: 'create',
    cardId: null,
    front: '',
    back: '',
    initialFront: '',
    initialBack: '',
    initialSubjectId: state.subjectId,
  };
}

/**
 * Detects if a trimmed front matches another existing card in the same subject.
 */
export function hasDuplicateFront(input: {
  front: string;
  existingCards: readonly { id: string; front: string }[];
  excludeCardId?: string | null;
}): boolean {
  const trimmed = input.front.trim();
  if (trimmed.length === 0) {
    return false;
  }
  const otherFronts = input.existingCards
    .filter(c => c.id !== input.excludeCardId)
    .map(c => c.front);
  return isDuplicate(trimmed, otherFronts);
}
