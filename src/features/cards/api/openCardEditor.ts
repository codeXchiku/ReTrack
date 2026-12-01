import { navigateToScreen } from '@/core/navigation';

export type OpenCardEditorParams =
  | { mode: 'create'; subjectId?: string }
  | { mode: 'edit'; cardId: string };

/**
 * Opens the root-stack CardEditor modal screen from anywhere in the app.
 */
export function openCardEditor(params: OpenCardEditorParams): void {
  navigateToScreen('CardEditor', params);
}
