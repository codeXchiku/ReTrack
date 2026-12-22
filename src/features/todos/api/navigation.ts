import { navigateToScreen } from '@/core/navigation';
import { today } from '@/core/time';

export type OpenTodoEditorParams =
  | {
      mode: 'create';
      day: string;
      parentId?: string;
      parentTitle?: string;
    }
  | {
      mode: 'edit';
      id: string;
    };

/**
 * Navigates to the TodoDay root screen for the given calendar day (defaults to today).
 */
export function openTodoDay(day: string = today()): void {
  navigateToScreen('TodoDay', { day });
}

/**
 * Navigates to the TodoHistory root screen listing all past days with to-dos.
 */
export function openTodoHistory(): void {
  navigateToScreen('TodoHistory');
}

/**
 * Opens the TodoEditor transparent modal in create or edit mode.
 */
export function openTodoEditor(params: OpenTodoEditorParams): void {
  navigateToScreen('TodoEditor', params);
}
