/**
 * Pure review session helpers: quota count preview, Card <-> CardRow mapping,
 * schedule input mapping, and next-due label formatting.
 * No React Native or database imports; time-dependent functions take explicit timestamps.
 */

import { dailyNewLimit } from './queue';
import {
  formatInterval,
  HOUR_MS,
  MINUTE_MS,
  type SchedState,
} from './scheduler';
import type { Card, CardRow } from './types';

export interface PreviewCountsInput {
  dueCount: number;
  newCount: number;
  newIntroducedToday: number;
  limit?: number;
}

export interface PreviewCountsResult {
  due: number;
  newCards: number;
  total: number;
}

/**
 * Computes actionable due & new card counts matching `buildQueue` + `dailyNewLimit` rules.
 */
export function previewCounts(input: PreviewCountsInput): PreviewCountsResult {
  const safeDue = Math.max(0, input.dueCount);
  const safeNew = Math.max(0, input.newCount);
  const safeIntroducedToday = Math.max(0, input.newIntroducedToday);

  const allowedNew = Math.max(
    0,
    dailyNewLimit(safeDue) - safeIntroducedToday,
  );
  const availableNew = Math.min(safeNew, allowedNew);

  if (input.limit === undefined) {
    return {
      due: safeDue,
      newCards: availableNew,
      total: safeDue + availableNew,
    };
  }

  if (input.limit <= 0) {
    return { due: 0, newCards: 0, total: 0 };
  }

  const cappedDue = Math.min(safeDue, input.limit);
  const remainingSlots = Math.max(0, input.limit - cappedDue);
  const cappedNew = Math.min(availableNew, remainingSlots);

  return {
    due: cappedDue,
    newCards: cappedNew,
    total: cappedDue + cappedNew,
  };
}

/**
 * Converts a camelCase `Card` domain object into a snake_case `CardRow` for `buildQueue`.
 */
export function cardToRow(card: Card): CardRow {
  return {
    id: card.id,
    subject_id: card.subjectId,
    front: card.front,
    back: card.back,
    ease: card.ease,
    interval_days: card.intervalDays,
    reps: card.reps,
    lapses: card.lapses,
    due_at: card.dueAt,
    introduced_at: card.introducedAt,
    last_reviewed_at: card.lastReviewedAt,
    created_at: card.createdAt,
    updated_at: card.updatedAt,
  };
}

/**
 * Converts a snake_case `CardRow` back into a camelCase `Card`.
 */
export function rowToCard(row: CardRow): Card {
  return {
    id: row.id,
    subjectId: row.subject_id,
    front: row.front,
    back: row.back,
    ease: row.ease,
    intervalDays: row.interval_days,
    reps: row.reps,
    lapses: row.lapses,
    dueAt: row.due_at,
    introducedAt: row.introduced_at,
    lastReviewedAt: row.last_reviewed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Builds the `SchedState` input expected by `schedule()` and `previewIntervals()`.
 */
export function toSchedState(card: Card): SchedState {
  return {
    ease: card.ease,
    intervalDays: card.intervalDays,
    reps: card.reps,
    lapses: card.lapses,
    dueAt: card.dueAt,
    isNew: card.introducedAt === null,
  };
}

/**
 * Formats the main review count headline (e.g. "12 due - 3 new").
 */
export function formatReviewCountsSummary(due: number, newCards: number): string {
  return `${Math.max(0, due)} due - ${Math.max(0, newCards)} new`;
}

/**
 * Formats a human-readable time until the next scheduled card (e.g. "Next card in 3h" or "Next card tomorrow").
 */
export function formatNextDueText(
  nextDueAt: number | null,
  now: number,
  endOfToday: number,
  endOfTomorrow: number,
): string | null {
  if (nextDueAt === null) {
    return null;
  }

  const diffMs = Math.max(0, nextDueAt - now);
  if (diffMs < 12 * HOUR_MS || nextDueAt <= endOfToday) {
    return `Next card in ${formatInterval(Math.max(MINUTE_MS, diffMs))}`;
  }

  if (nextDueAt <= endOfTomorrow) {
    return 'Next card tomorrow';
  }

  return `Next card in ${formatInterval(diffMs)}`;
}
