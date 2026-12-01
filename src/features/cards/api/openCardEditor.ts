import { showToast } from '@/core/ui';

export type OpenCardEditorParams =
  | { mode: 'create'; subjectId?: string }
  | { mode: 'edit'; cardId: string };

/**
 * Opens the flashcard editor modal/screen.
 * Stub implementation until SD-020.
 */
export function openCardEditor(_params: OpenCardEditorParams): void {
  showToast('Editor arrives in the next step');
}
