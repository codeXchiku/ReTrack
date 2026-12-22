import dayjs from 'dayjs';
import { addDays } from '@/core/time';
import type { TodoTitleValidationResult } from './types';

export const MAX_TOP_LEVEL_PER_DAY = 50;
export const MAX_SUBTASKS_PER_PARENT = 30;
export const TODO_TITLE_MAX_LEN = 120;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Checks whether a string is a valid calendar date in strict 'YYYY-MM-DD' form.
 */
export function isValidDayString(day: string): boolean {
  if (!DAY_RE.test(day)) {
    return false;
  }
  const [yStr, mStr, dStr] = day.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Validates and trims a to-do or sub-task title (1..120 characters).
 */
export function validateTitle(raw: string): TodoTitleValidationResult {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: 'empty' };
  }
  if (trimmed.length > TODO_TITLE_MAX_LEN) {
    return { ok: false, error: 'too_long' };
  }
  return { ok: true, value: trimmed };
}

/**
 * Returns true if another top-level to-do can be added to a day.
 */
export function canAddTopLevel(count: number): boolean {
  return count < MAX_TOP_LEVEL_PER_DAY;
}

/**
 * Returns true if another sub-task can be added to a parent to-do.
 */
export function canAddSubtask(count: number): boolean {
  return count < MAX_SUBTASKS_PER_PARENT;
}

/**
 * Formats a calendar day relative to `today`:
 * - Today -> 'Today'
 * - Yesterday -> 'Yesterday'
 * - Same year -> 'Mon, 14 Dec'
 * - Different year -> 'Mon, 14 Dec 2025'
 */
export function dayLabel(day: string, today: string): string {
  if (day === today) {
    return 'Today';
  }
  if (day === addDays(today, -1)) {
    return 'Yesterday';
  }
  const parsed = dayjs(`${day}T00:00:00`);
  if (!parsed.isValid()) {
    return day;
  }
  const sameYear = day.slice(0, 4) === today.slice(0, 4);
  return sameYear ? parsed.format('ddd, D MMM') : parsed.format('ddd, D MMM YYYY');
}

/**
 * Returns true when `day` precedes `today`.
 */
export function isPastDay(day: string, today: string): boolean {
  return day < today;
}
