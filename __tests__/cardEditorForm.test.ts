import {
  createInitialFormState,
  hasDuplicateFront,
  isCardEditorDirty,
  resetAfterSaveAndNext,
  resolveDefaultSubjectId,
  validateCardEditorForm,
} from '../src/features/cards/logic/cardEditorForm';
import { CARD_TEXT_MAX_LEN } from '../src/features/cards/logic/validateCard';

describe('resolveDefaultSubjectId()', () => {
  it('prefers paramSubjectId, then lastSubjectId, then first available subject', () => {
    const available = ['s1', 's2', 's3'];

    expect(
      resolveDefaultSubjectId({
        paramSubjectId: 's2',
        lastSubjectId: 's3',
        availableSubjectIds: available,
      }),
    ).toBe('s2');

    expect(
      resolveDefaultSubjectId({
        paramSubjectId: undefined,
        lastSubjectId: 's3',
        availableSubjectIds: available,
      }),
    ).toBe('s3');

    expect(
      resolveDefaultSubjectId({
        paramSubjectId: undefined,
        lastSubjectId: null,
        availableSubjectIds: available,
      }),
    ).toBe('s1');
  });

  it('ignores stale/deleted paramSubjectId or lastSubjectId and falls back cleanly', () => {
    expect(
      resolveDefaultSubjectId({
        paramSubjectId: 'deleted_1',
        lastSubjectId: 's2',
        availableSubjectIds: ['s1', 's2'],
      }),
    ).toBe('s2');

    expect(
      resolveDefaultSubjectId({
        paramSubjectId: 'deleted_1',
        lastSubjectId: 'deleted_2',
        availableSubjectIds: ['s1', 's2'],
      }),
    ).toBe('s1');

    expect(
      resolveDefaultSubjectId({
        paramSubjectId: 's1',
        lastSubjectId: 's1',
        availableSubjectIds: [],
      }),
    ).toBeNull();
  });
});

describe('createInitialFormState()', () => {
  it('initializes empty fields with resolved subject in create mode', () => {
    const state = createInitialFormState({
      mode: 'create',
      lastSubjectId: 's2',
      availableSubjectIds: ['s1', 's2'],
    });

    expect(state).toEqual({
      mode: 'create',
      cardId: null,
      front: '',
      back: '',
      subjectId: 's2',
      initialFront: '',
      initialBack: '',
      initialSubjectId: 's2',
    });
  });

  it('populates existing card values in edit mode', () => {
    const state = createInitialFormState({
      mode: 'edit',
      card: {
        id: 'c1',
        front: 'What is ATP?',
        back: 'Energy currency of the cell',
        subjectId: 's1',
      },
    });

    expect(state).toEqual({
      mode: 'edit',
      cardId: 'c1',
      front: 'What is ATP?',
      back: 'Energy currency of the cell',
      subjectId: 's1',
      initialFront: 'What is ATP?',
      initialBack: 'Energy currency of the cell',
      initialSubjectId: 's1',
    });
  });
});

describe('validateCardEditorForm()', () => {
  it('blocks empty, spaces-only, and over-500-char front/back with messages', () => {
    const blank = validateCardEditorForm({
      front: '   ',
      back: '\n\t  ',
      subjectId: 's1',
    });
    expect(blank.valid).toBe(false);
    expect(blank.errors.front).toBe('Front cannot be empty.');
    expect(blank.errors.back).toBe('Back cannot be empty.');

    const tooLongText = 'a'.repeat(CARD_TEXT_MAX_LEN + 1);
    const overLimit = validateCardEditorForm({
      front: tooLongText,
      back: tooLongText,
      subjectId: 's1',
    });
    expect(overLimit.valid).toBe(false);
    expect(overLimit.errors.front).toBe('Front must be 500 characters or fewer.');
    expect(overLimit.errors.back).toBe('Back must be 500 characters or fewer.');
  });

  it('requires a subject and trims valid values', () => {
    const noSubject = validateCardEditorForm({
      front: '  Question  ',
      back: '  Answer ',
      subjectId: null,
    });
    expect(noSubject.valid).toBe(false);
    expect(noSubject.errors.subject).toBe('Please select a subject.');

    const ok = validateCardEditorForm({
      front: '  Question  ',
      back: '  Answer ',
      subjectId: 's1',
    });
    expect(ok.valid).toBe(true);
    expect(ok.errors).toEqual({});
    expect(ok.trimmedFront).toBe('Question');
    expect(ok.trimmedBack).toBe('Answer');
  });
});

describe('isCardEditorDirty()', () => {
  it('checks unsaved text in create mode (subject switch alone is not dirty)', () => {
    const clean = createInitialFormState({
      mode: 'create',
      availableSubjectIds: ['s1', 's2'],
    });
    expect(isCardEditorDirty(clean)).toBe(false);
    expect(isCardEditorDirty({ ...clean, subjectId: 's2' })).toBe(false);
    expect(isCardEditorDirty({ ...clean, front: 'Hello' })).toBe(true);
    expect(isCardEditorDirty({ ...clean, back: 'World' })).toBe(true);
    expect(isCardEditorDirty({ ...clean, front: '   ' })).toBe(true);
  });

  it('checks text and subject changes in edit mode', () => {
    const initial = createInitialFormState({
      mode: 'edit',
      card: { id: 'c1', front: 'Q', back: 'A', subjectId: 's1' },
    });
    expect(isCardEditorDirty(initial)).toBe(false);
    expect(isCardEditorDirty({ ...initial, front: 'Q2' })).toBe(true);
    expect(isCardEditorDirty({ ...initial, back: 'A2' })).toBe(true);
    expect(isCardEditorDirty({ ...initial, subjectId: 's2' })).toBe(true);
  });
});

describe('resetAfterSaveAndNext()', () => {
  it('clears front and back while preserving chosen subjectId', () => {
    const current = {
      mode: 'create' as const,
      cardId: null,
      front: 'Q1',
      back: 'A1',
      subjectId: 's2',
      initialFront: '',
      initialBack: '',
      initialSubjectId: 's1',
    };

    const next = resetAfterSaveAndNext(current);
    expect(next).toEqual({
      mode: 'create',
      cardId: null,
      front: '',
      back: '',
      subjectId: 's2',
      initialFront: '',
      initialBack: '',
      initialSubjectId: 's2',
    });
    expect(isCardEditorDirty(next)).toBe(false);
  });
});

describe('hasDuplicateFront()', () => {
  const existingCards = [
    { id: 'c1', front: 'Define entropy' },
    { id: 'c2', front: "Ohm's Law" },
  ];

  it('matches case-insensitively and trimmed while excluding self in edit mode', () => {
    expect(
      hasDuplicateFront({
        front: '  define ENTROPY ',
        existingCards,
      }),
    ).toBe(true);

    expect(
      hasDuplicateFront({
        front: 'define entropy',
        existingCards,
        excludeCardId: 'c1',
      }),
    ).toBe(false);

    expect(
      hasDuplicateFront({
        front: '   ',
        existingCards,
      }),
    ).toBe(false);
  });
});
