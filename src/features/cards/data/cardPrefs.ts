import { createSetting, type Setting } from '@/core/storage';

/**
 * Persisted ID of the last subject used when saving a flashcard.
 */
export const lastSubjectIdSetting: Setting<string | null> =
  createSetting<string | null>('cards.lastSubjectId', null);
