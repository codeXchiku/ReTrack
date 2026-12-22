/**
 * Domain models and result types for the two-level day-scoped to-do feature.
 */

export interface Todo {
  id: string;
  parentId: string | null;
  day: string;
  title: string;
  done: boolean;
  doneAt: number | null;
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

export interface TodoRow {
  id: string;
  parent_id: string | null;
  day: string;
  title: string;
  done: number;
  done_at: number | null;
  sort_order: number;
  created_at: number;
  updated_at: number;
}

export interface TodoNode extends Todo {
  children: Todo[];
}

export interface TodoPatch {
  id: string;
  done: boolean;
  doneAt: number | null;
}

export interface TodoCounts {
  done: number;
  left: number;
  total: number;
}

export interface PastDaySummary {
  day: string;
  done: number;
  left: number;
  total: number;
}

export type TodoTitleError = 'empty' | 'too_long';

export type TodoTitleValidationResult =
  | { ok: true; value: string }
  | { ok: false; error: TodoTitleError };

export type TodoRepoError =
  | TodoTitleError
  | 'limit_reached'
  | 'parent_invalid'
  | 'past_day'
  | 'not_found';

export type TodoResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: TodoRepoError };

export interface ToggleTodoOutcome {
  id: string;
  day: string;
  done: boolean;
  parentAutoCompleted: boolean;
  parentReopened: boolean;
  parentTitle: string;
}
