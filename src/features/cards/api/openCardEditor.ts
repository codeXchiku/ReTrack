import { navigateToScreen, navigationRef } from '@/core/navigation';

export type OpenCardEditorParams =
  | { mode: 'create'; subjectId?: string }
  | { mode: 'edit'; cardId: string };

/**
 * Opens the root-stack CardEditor modal screen from anywhere in the app.
 */
export function openCardEditor(params: OpenCardEditorParams): void {
  if (
    navigationRef?.isReady?.() &&
    navigationRef.getCurrentRoute()?.name === 'CardEditor'
  ) {
    return;
  }
  navigateToScreen('CardEditor', params);
}
