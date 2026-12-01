/**
 * Pure study-queue builder and session summary helpers for flashcards.
 * No React Native or database imports.
 */

import type { CardRow, Rating } from './types';

const REQUEUE_OFFSET = 5;

export interface BuildQueueInput {
  due: readonly CardRow[];
  newCards: readonly CardRow[];
  newIntroducedToday: number;
  now: number;
  startOfToday: number;
  limit?: number;
}

export interface SessionSummary {
  total: number;
  forgot: number;
  hard: number;
  easy: number;
  accuracyPct: number;
}

/**
 * Returns how many new cards may be introduced today based on current due backlog size.
 */
export function dailyNewLimit(dueCount: number): number {
  if (dueCount <= 30) {
    return 15;
  }
  if (dueCount <= 50) {
    return 10;
  }
  if (dueCount <= 100) {
    return 5;
  }
  return 0;
}

/**
 * Builds an ordered review queue:
 * 1) overdue cards (due_at < startOfToday) by due_at ascending
 * 2) cards due today (due_at >= startOfToday) by due_at ascending
 * 3) new cards by created_at ascending, capped by dailyNewLimit(due.length) - newIntroducedToday
 * When `limit` is provided, truncates the final list (due cards first).
 */
export function buildQueue(input: BuildQueueInput): CardRow[] {
  const { due, newCards, newIntroducedToday, startOfToday, limit } = input;

  const overdue: CardRow[] = [];
  const dueToday: CardRow[] = [];

  for (const card of due) {
    if (card.due_at < startOfToday) {
      overdue.push(card);
    } else {
      dueToday.push(card);
    }
  }

  overdue.sort((a, b) => a.due_at - b.due_at || a.created_at - b.created_at);
  dueToday.sort((a, b) => a.due_at - b.due_at || a.created_at - b.created_at);

  const allowedNew = Math.max(
    0,
    dailyNewLimit(due.length) - Math.max(0, newIntroducedToday),
  );
  const selectedNew =
    allowedNew === 0
      ? []
      : [...newCards]
          .sort((a, b) => a.created_at - b.created_at)
          .slice(0, allowedNew);

  const combined = [...overdue, ...dueToday, ...selectedNew];

  if (limit === undefined) {
    return combined;
  }
  if (limit <= 0) {
    return [];
  }
  return combined.slice(0, limit);
}

/**
 * Inserts a forgotten card 5 positions later in the queue (or at the end when fewer remain).
 * Returns a new array without mutating the input.
 */
export function requeueForgotten<T>(
  queue: readonly T[],
  index: number,
  card: T,
): T[] {
  const next = [...queue];
  const insertAt = Math.min(next.length, Math.max(0, index + REQUEUE_OFFSET));
  next.splice(insertAt, 0, card);
  return next;
}

/**
 * Summarizes review ratings for a completed card session.
 */
export function sessionSummary(results: readonly Rating[]): SessionSummary {
  let forgot = 0;
  let hard = 0;
  let easy = 0;

  for (const rating of results) {
    if (rating === 'forgot') {
      forgot += 1;
    } else if (rating === 'hard') {
      hard += 1;
    } else {
      easy += 1;
    }
  }

  const total = results.length;
  const accuracyPct =
    total === 0 ? 0 : Math.round((100 * (hard + easy)) / total);

  return {
    total,
    forgot,
    hard,
    easy,
    accuracyPct,
  };
}
