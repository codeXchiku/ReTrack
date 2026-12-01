import { create } from 'zustand';
import { haptic, type HapticKind } from '@/core/feedback';
import { endOfDay, startOfDay } from '@/core/time';
import { showToast } from '@/core/ui';
import {
  countIntroducedSince,
  getDueCards,
  getNewCards,
  recordReview,
} from '../data/cardsRepo';
import { buildQueue, requeueForgotten } from '../logic/queue';
import { cardToRow, rowToCard, toSchedState } from '../logic/reviewQueue';
import { schedule } from '../logic/scheduler';
import type { Card, Rating, RecordReviewInput } from '../logic/types';

export type ReviewSessionStatus = 'idle' | 'loading' | 'running' | 'done';

export interface BeginReviewOptions {
  limit?: number;
}

export interface ReviewSessionDeps {
  getDueCards: (endOfTodayMs: number, limit?: number) => Promise<Card[]>;
  getNewCards: (limit?: number) => Promise<Card[]>;
  countIntroducedSince: (startOfDayMs: number) => Promise<number>;
  recordReview: (input: RecordReviewInput) => Promise<Card>;
  haptic: (kind: HapticKind) => void;
  showToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
  now: () => number;
}

export interface ReviewSessionState {
  queue: Card[];
  index: number;
  flipped: boolean;
  results: Rating[];
  status: ReviewSessionStatus;
  isSubmitting: boolean;
  begin: (options?: BeginReviewOptions) => Promise<void>;
  flip: () => void;
  answer: (rating: Rating) => Promise<boolean>;
  finish: () => void;
  end: () => void;
}

const DUE_FETCH_LIMIT = 10_000;
const NEW_FETCH_LIMIT = 50;

const defaultDeps: ReviewSessionDeps = {
  getDueCards: (endOfTodayMs, limit) => getDueCards(endOfTodayMs, limit),
  getNewCards: limit => getNewCards(limit),
  countIntroducedSince: startOfDayMs => countIntroducedSince(startOfDayMs),
  recordReview: input => recordReview(input),
  haptic,
  showToast,
  now: () => Date.now(),
};

/**
 * Factory creating an in-memory Zustand review session store with injectable dependencies.
 */
export function createReviewSessionStore(
  deps: ReviewSessionDeps = defaultDeps,
) {
  let runToken = 0;

  return create<ReviewSessionState>((set, get) => ({
    queue: [],
    index: 0,
    flipped: false,
    results: [],
    status: 'idle',
    isSubmitting: false,

    begin: async (options?: BeginReviewOptions) => {
      runToken += 1;
      const myToken = runToken;

      set({
        queue: [],
        index: 0,
        flipped: false,
        results: [],
        status: 'loading',
        isSubmitting: false,
      });

      try {
        const now = deps.now();
        const startMs = startOfDay(now);
        const endMs = endOfDay(now);

        const [due, newCards, newIntroducedToday] = await Promise.all([
          deps.getDueCards(endMs, DUE_FETCH_LIMIT),
          deps.getNewCards(NEW_FETCH_LIMIT),
          deps.countIntroducedSince(startMs),
        ]);

        if (myToken !== runToken) {
          return;
        }

        const builtRows = buildQueue({
          due: due.map(cardToRow),
          newCards: newCards.map(cardToRow),
          newIntroducedToday,
          now,
          startOfToday: startMs,
          limit: options?.limit,
        });
        const queue = builtRows.map(rowToCard);

        set({
          queue,
          index: 0,
          flipped: false,
          results: [],
          status: queue.length === 0 ? 'done' : 'running',
          isSubmitting: false,
        });
      } catch {
        if (myToken !== runToken) {
          return;
        }
        deps.showToast('Could not load review cards', 'error');
        set({
          queue: [],
          index: 0,
          flipped: false,
          results: [],
          status: 'idle',
          isSubmitting: false,
        });
      }
    },

    flip: () => {
      const { status, flipped } = get();
      if (status !== 'running' || flipped) {
        return;
      }
      set({ flipped: true });
    },

    answer: async (rating: Rating): Promise<boolean> => {
      const state = get();
      const card = state.queue[state.index];
      if (state.status !== 'running' || !card || state.isSubmitting) {
        return false;
      }

      const activeToken = runToken;
      set({ isSubmitting: true });

      try {
        const now = deps.now();
        const next = schedule(toSchedState(card), rating, now);
        const updatedCard = await deps.recordReview({
          cardId: card.id,
          rating,
          reviewedAt: now,
          next,
          intervalBefore: card.intervalDays,
        });

        if (activeToken !== runToken) {
          return false;
        }

        deps.haptic('light');

        const latest = get();
        const nextQueue =
          rating === 'forgot'
            ? requeueForgotten(latest.queue, latest.index, updatedCard)
            : latest.queue;
        const nextIndex = latest.index + 1;
        const nextResults = [...latest.results, rating];
        const completed = nextIndex >= nextQueue.length;

        set({
          queue: nextQueue,
          index: nextIndex,
          flipped: false,
          results: nextResults,
          status: completed ? 'done' : 'running',
          isSubmitting: false,
        });
        return true;
      } catch {
        if (activeToken !== runToken) {
          return false;
        }
        deps.showToast('Could not save review', 'error');
        set({ isSubmitting: false });
        return false;
      }
    },

    finish: () => {
      const { status } = get();
      if (status === 'running') {
        set({ status: 'done', flipped: false, isSubmitting: false });
      }
    },

    end: () => {
      runToken += 1;
      set({
        queue: [],
        index: 0,
        flipped: false,
        results: [],
        status: 'idle',
        isSubmitting: false,
      });
    },
  }));
}

export const useReviewSessionStore = createReviewSessionStore();
