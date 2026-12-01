/**
 * Pure flashcard spaced-repetition scheduler.
 * No React Native or database imports; all time-dependent logic takes `now`.
 */

import type { Rating } from './types';

export type { Rating } from './types';

export const START_EASE = 2.5;
export const MIN_EASE = 1.3;
export const MAX_EASE = 3.0;
export const DAY_MS = 86_400_000;
export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const RELEARN_MS = 10 * MINUTE_MS;
export const MASTERED_INTERVAL_DAYS = 21;

export interface SchedState {
  ease: number;
  intervalDays: number;
  reps: number;
  lapses: number;
  dueAt: number;
  isNew: boolean;
}

export interface SchedResult {
  ease: number;
  intervalDays: number;
  reps: number;
  lapses: number;
  dueAt: number;
}

export interface IntervalPreviews {
  forgot: string;
  hard: string;
  easy: string;
}

function clampEase(value: number): number {
  const safe = Number.isFinite(value) ? value : START_EASE;
  // Normalize binary float subtraction drift (e.g. 2.3 - 0.2 = 2.0999999999999996)
  const normalized = Math.round(safe * 10_000) / 10_000;
  return Math.min(MAX_EASE, Math.max(MIN_EASE, normalized));
}

function computeHardInterval(prevInterval: number, reps: number): number {
  if (reps === 0) {
    return 1;
  }
  return Math.max(prevInterval + 1, Math.round(prevInterval * 1.2));
}

/**
 * Computes the next scheduling state for a card given a review rating and current timestamp.
 */
export function schedule(
  card: SchedState,
  rating: Rating,
  now: number,
): SchedResult {
  const prevEase = clampEase(card.ease);
  const prevInterval = Math.max(0, Math.round(card.intervalDays));

  if (rating === 'forgot') {
    return {
      reps: 0,
      lapses: card.isNew ? card.lapses : card.lapses + 1,
      intervalDays: 1,
      ease: clampEase(prevEase - 0.2),
      dueAt: now + RELEARN_MS,
    };
  }

  const hardInterval = computeHardInterval(prevInterval, card.reps);

  if (rating === 'hard') {
    return {
      reps: card.reps + 1,
      lapses: card.lapses,
      intervalDays: hardInterval,
      ease: clampEase(prevEase - 0.15),
      dueAt: now + hardInterval * DAY_MS,
    };
  }

  const easyInterval =
    card.reps === 0
      ? 3
      : Math.max(hardInterval + 1, Math.round(prevInterval * prevEase));

  return {
    reps: card.reps + 1,
    lapses: card.lapses,
    intervalDays: easyInterval,
    ease: clampEase(prevEase + 0.15),
    dueAt: now + easyInterval * DAY_MS,
  };
}

/**
 * Formats a positive millisecond duration into a compact interval label
 * ('10m', 'Nh', 'Nd', 'Nmo', or 'Ny').
 */
export function formatInterval(diffMs: number): string {
  const safeMs = Math.max(0, diffMs);

  if (safeMs < HOUR_MS) {
    const mins = Math.max(1, Math.floor(safeMs / MINUTE_MS));
    return `${mins}m`;
  }

  if (safeMs < DAY_MS) {
    const hours = Math.floor(safeMs / HOUR_MS);
    return `${hours}h`;
  }

  const days = Math.round(safeMs / DAY_MS);
  if (days < 30) {
    return `${days}d`;
  }

  if (days < 365) {
    return `${Math.round(days / 30)}mo`;
  }

  const years = Math.round((days / 365) * 10) / 10;
  return `${years}y`;
}

/**
 * Returns formatted button interval labels for all three ratings from the card's current state.
 */
export function previewIntervals(
  card: SchedState,
  now: number,
): IntervalPreviews {
  const forgotResult = schedule(card, 'forgot', now);
  const hardResult = schedule(card, 'hard', now);
  const easyResult = schedule(card, 'easy', now);

  return {
    forgot: formatInterval(forgotResult.dueAt - now),
    hard: formatInterval(hardResult.dueAt - now),
    easy: formatInterval(easyResult.dueAt - now),
  };
}

/**
 * Returns whether a card's current interval meets the mastered threshold.
 */
export function isMastered(intervalDays: number): boolean {
  return intervalDays >= MASTERED_INTERVAL_DAYS;
}
