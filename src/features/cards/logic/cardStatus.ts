/**
 * Pure presentation and pagination helpers for card library lists.
 * No React Native or database imports; time-dependent functions take `now` and `endOfToday`.
 */

import { formatInterval, MINUTE_MS } from './scheduler';
import type { Card } from './types';

export const SUBJECT_CARDS_PAGE_SIZE = 30;

export type CardStatusKind = 'new' | 'due' | 'upcoming';

export interface CardStatusInput {
  introducedAt: number | null;
  dueAt: number;
}

/**
 * Classifies a card as 'new', 'due', or 'upcoming'.
 */
export function cardStatusKind(
  card: CardStatusInput,
  now: number,
  endOfToday: number,
): CardStatusKind {
  if (card.introducedAt === null) {
    return 'new';
  }
  if (card.dueAt <= endOfToday || card.dueAt <= now) {
    return 'due';
  }
  return 'upcoming';
}

/**
 * Returns the badge label ('NEW', 'DUE', or 'in Nd' / 'in Nmo') for a card row.
 */
export function cardStatusLabel(
  card: CardStatusInput,
  now: number,
  endOfToday: number,
): string {
  const kind = cardStatusKind(card, now, endOfToday);
  if (kind === 'new') {
    return 'NEW';
  }
  if (kind === 'due') {
    return 'DUE';
  }
  const diffMs = Math.max(MINUTE_MS, card.dueAt - now);
  return `in ${formatInterval(diffMs)}`;
}

/**
 * Formats the subtitle for a subject row in LibraryScreen.
 */
export function formatSubjectCardCounts(total: number, due: number): string {
  const safeTotal = Math.max(0, total);
  const safeDue = Math.max(0, due);
  const base = safeTotal === 1 ? '1 card' : `${safeTotal} cards`;
  if (safeDue === 0) {
    return base;
  }
  return `${base}  |  ${safeDue} due`;
}

/**
 * Appends a page of cards to an existing list while deduplicating by card id.
 */
export function appendCardPage(
  existing: readonly Card[],
  incoming: readonly Card[],
): Card[] {
  if (incoming.length === 0) {
    return [...existing];
  }
  const seen = new Set(existing.map(c => c.id));
  const merged = [...existing];
  for (const card of incoming) {
    if (!seen.has(card.id)) {
      seen.add(card.id);
      merged.push(card);
    }
  }
  return merged;
}

/**
 * Returns true when a fetched page likely has subsequent pages.
 */
export function hasMoreCards(
  fetchedCount: number,
  pageSize: number = SUBJECT_CARDS_PAGE_SIZE,
): boolean {
  return fetchedCount >= pageSize;
}
