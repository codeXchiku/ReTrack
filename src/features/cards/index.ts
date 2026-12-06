/**
 * Public API for the cards feature.
 * All other features import ONLY from this file.
 */

import type { Db } from '@/core/db';
import { endOfDay, startOfDay } from '@/core/time';
import { countDue, getCardStats } from './data/cardsRepo';
import type { CardStats } from './logic/types';

export type {
  Card,
  CardRow,
  CardStats,
  Rating,
  RecordReviewInput,
  SubjectCardCounts,
} from './logic/types';

export {
  CARD_TEXT_MAX_LEN,
  isDuplicate,
  validateCard,
  type CardValidationError,
  type CardValidationResult,
} from './logic/validateCard';

export {
  createInitialFormState,
  hasDuplicateFront,
  isCardEditorDirty,
  resetAfterSaveAndNext,
  resolveDefaultSubjectId,
  validateCardEditorForm,
  type CardEditorErrors,
  type CardEditorFormState,
  type CardEditorMode,
  type CardEditorValidationResult,
} from './logic/cardEditorForm';

export {
  DAY_MS,
  formatInterval,
  HOUR_MS,
  isMastered,
  MASTERED_INTERVAL_DAYS,
  MAX_EASE,
  MIN_EASE,
  MINUTE_MS,
  previewIntervals,
  RELEARN_MS,
  schedule,
  START_EASE,
  type IntervalPreviews,
  type SchedResult,
  type SchedState,
} from './logic/scheduler';

export {
  buildQueue,
  dailyNewLimit,
  requeueForgotten,
  sessionSummary,
  type BuildQueueInput,
  type SessionSummary,
} from './logic/queue';

export {
  clearAllCards,
  countDue,
  countIntroducedSince,
  countNew,
  countsBySubject,
  countTotalReviews,
  createCard,
  deleteCard,
  getCard,
  getCardStats,
  getDueCards,
  getNewCards,
  getNextDueAt,
  listBySubject,
  recordReview,
  updateCard,
  type CardRepoError,
  type CardResult,
  type CreateCardInput,
  type ListCardsOptions,
  type UpdateCardInput,
} from './data/cardsRepo';

export {
  cardToRow,
  formatNextDueText,
  formatReviewCountsSummary,
  previewCounts,
  rowToCard,
  toSchedState,
  type PreviewCountsInput,
  type PreviewCountsResult,
} from './logic/reviewQueue';

export {
  ReviewSession,
  type ReviewSessionProps,
} from './components/ReviewSession';

export {
  createReviewSessionStore,
  useReviewSessionStore,
  type BeginReviewOptions,
  type ReviewSessionDeps,
  type ReviewSessionState,
  type ReviewSessionStatus,
} from './store/reviewSessionStore';

export {
  appendCardPage,
  cardStatusKind,
  cardStatusLabel,
  formatSubjectCardCounts,
  hasMoreCards,
  SUBJECT_CARDS_PAGE_SIZE,
  type CardStatusInput,
  type CardStatusKind,
} from './logic/cardStatus';

export {
  openCardEditor,
  type OpenCardEditorParams,
} from './api/openCardEditor';

export {
  BREAK_REVIEW_LIMIT,
  breakCount,
  formatBreakButtonTitle,
  formatBreakCardTitle,
  formatBreakCountdown,
  getBreakBannerState,
  type BreakBannerFocusSnapshot,
  type BreakBannerViewState,
  type BreakPhase,
  type BreakTimerStatus,
} from './logic/breakReview';

export {
  BreakBanner,
  type BreakBannerProps,
} from './components/BreakBanner';
export { BreakReviewCard } from './components/BreakReviewCard';

export {
  validateCardsBackup,
  type CardsBackupPayload,
  type CardsValidationResult,
  type ReviewRow,
} from './data/backupProvider';

export {
  useAvailableNewCount,
  useCardCounts,
  useCardStats,
  useDueCount,
  useTotalReviewsCount,
} from './data/hooks';
export { setupCardsListeners, useCardsStore } from './store/cardsStore';

/**
 * Minimal cross-feature read API for home/stats/focus features.
 */
export const cardsApi = {
  countDue: (
    endOfTodayMs: number = endOfDay(Date.now()),
    db?: Db,
  ): Promise<number> => countDue(endOfTodayMs, db),
  getCardStats: (
    startOfDayMs: number = startOfDay(Date.now()),
    db?: Db,
  ): Promise<CardStats> => getCardStats(startOfDayMs, db),
};
