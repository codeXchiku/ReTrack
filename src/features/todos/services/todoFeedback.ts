import { haptic } from '@/core/feedback';
import { confirm, showToast } from '@/core/ui';
import { deleteDay, deleteTodo, toggleTodo } from '../data/todosRepo';
import {
  MAX_SUBTASKS_PER_PARENT,
  MAX_TOP_LEVEL_PER_DAY,
  TODO_TITLE_MAX_LEN,
} from '../logic/todoRules';
import type { PastDaySummary, Todo, TodoCounts, TodoRepoError } from '../logic/types';

/**
 * Formats a user-facing error message for repository validation failures.
 */
export function formatTodoRepoError(error: TodoRepoError, isSubtask = false): string {
  switch (error) {
    case 'empty':
      return 'Title cannot be empty.';
    case 'too_long':
      return `Title must be ${TODO_TITLE_MAX_LEN} characters or fewer.`;
    case 'limit_reached':
      return isSubtask
        ? `Limit reached (${MAX_SUBTASKS_PER_PARENT} sub-tasks per to-do).`
        : `Daily limit reached (${MAX_TOP_LEVEL_PER_DAY} to-dos per day).`;
    case 'parent_invalid':
      return 'Parent to-do is no longer valid.';
    case 'past_day':
      return 'New to-dos can only be added for today.';
    case 'not_found':
      return 'This to-do no longer exists.';
  }
}

/**
 * Toggles a to-do item and triggers appropriate haptic/toast feedback.
 * Returns `completedTodayNow: true` when this toggle completes the final open top-level item of today.
 */
export async function toggleTodoWithFeedback(options: {
  id: string;
  isToday: boolean;
  wasTopLevelLeftBefore: number;
}): Promise<{ ok: boolean; completedTodayNow: boolean }> {
  const res = await toggleTodo(options.id);
  if (!res.ok) {
    showToast(formatTodoRepoError(res.error), 'error');
    return { ok: false, completedTodayNow: false };
  }

  if (res.value.parentAutoCompleted) {
    haptic('success');
    showToast(`${res.value.parentTitle} completed`, 'success');
  } else {
    haptic('light');
  }

  // Note: callers verify post-toggle day summary left===0, while parent/single done transition hints eligibility
  const completedTodayNow =
    options.isToday && options.wasTopLevelLeftBefore === 1 && res.value.done &&
    (res.value.parentAutoCompleted || true);

  return { ok: true, completedTodayNow };
}

/**
 * Prompts a destructive confirmation dialog and deletes a single to-do or parent + sub-tasks.
 */
export async function confirmAndDeleteTodo(
  todo: Pick<Todo, 'id' | 'title'>,
  subTaskCount: number,
): Promise<boolean> {
  const title = subTaskCount > 0 ? 'Delete to-do?' : 'Delete item?';
  const message =
    subTaskCount > 0
      ? `Delete ${todo.title} and its ${subTaskCount} sub-task${subTaskCount === 1 ? '' : 's'}?`
      : `Delete "${todo.title}"?`;

  const confirmed = await confirm({
    title,
    message,
    confirmLabel: 'Delete',
    cancelLabel: 'Cancel',
    destructive: true,
  });

  if (!confirmed) {
    return false;
  }

  const res = await deleteTodo(todo.id);
  if (!res.ok) {
    showToast(formatTodoRepoError(res.error), 'error');
    return false;
  }
  return true;
}

/**
 * Prompts a destructive confirmation dialog and deletes every to-do for a past day.
 */
export async function confirmAndDeleteDay(
  summary: Pick<PastDaySummary, 'day' | 'total'>,
  dayDisplayLabel: string,
): Promise<boolean> {
  const count = summary.total;
  const confirmed = await confirm({
    title: `Delete ${dayDisplayLabel}?`,
    message: `Delete all ${count} to-do${count === 1 ? '' : 's'} from ${dayDisplayLabel}? This cannot be undone.`,
    confirmLabel: 'Delete',
    cancelLabel: 'Cancel',
    destructive: true,
  });

  if (!confirmed) {
    return false;
  }

  await deleteDay(summary.day);
  return true;
}

/**
 * Tracks whether Celebration should fire based on before/after top-level today summary.
 */
export function didCompleteAllToday(
  isToday: boolean,
  prevLeft: number,
  nextSummary: TodoCounts,
): boolean {
  return isToday && prevLeft > 0 && nextSummary.total > 0 && nextSummary.left === 0;
}
