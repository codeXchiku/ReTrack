import { buildQueue } from '../src/features/cards/logic/queue';
import {
  cardToRow,
  formatNextDueText,
  formatReviewCountsSummary,
  previewCounts,
  rowToCard,
  toSchedState,
} from '../src/features/cards/logic/reviewQueue';
import {
  DAY_MS,
  HOUR_MS,
  MINUTE_MS,
  START_EASE,
} from '../src/features/cards/logic/scheduler';
import type { Card, CardRow } from '../src/features/cards/logic/types';

const START_OF_TODAY = 1_700_006_400_000;
const NOW = START_OF_TODAY + 10 * HOUR_MS;
const END_OF_TODAY = START_OF_TODAY + DAY_MS - 1;
const END_OF_TOMORROW = START_OF_TODAY + 2 * DAY_MS - 1;

function makeDueRow(id: string, index: number): CardRow {
  return {
    id,
    subject_id: 'subj_1',
    front: `Q ${id}`,
    back: `A ${id}`,
    ease: START_EASE,
    interval_days: 2,
    reps: 1,
    lapses: 0,
    due_at: START_OF_TODAY + index * 1000,
    introduced_at: START_OF_TODAY - DAY_MS,
    last_reviewed_at: START_OF_TODAY - DAY_MS,
    created_at: START_OF_TODAY - 2 * DAY_MS + index,
    updated_at: START_OF_TODAY - DAY_MS,
  };
}

function makeNewRow(id: string, index: number): CardRow {
  return {
    id,
    subject_id: 'subj_1',
    front: `New Q ${id}`,
    back: `New A ${id}`,
    ease: START_EASE,
    interval_days: 0,
    reps: 0,
    lapses: 0,
    due_at: NOW - 10_000 + index,
    introduced_at: null,
    last_reviewed_at: null,
    created_at: NOW - 10_000 + index,
    updated_at: NOW - 10_000 + index,
  };
}

describe('previewCounts()', () => {
  it('matches buildQueue().length across quota thresholds, introduced counts, and limits', () => {
    const dueCases = [0, 1, 15, 30, 31, 50, 51, 100, 101];
    const newCases = [0, 3, 6, 15, 20];
    const introducedCases = [0, 5, 14, 15, 20];
    const limitCases: Array<number | undefined> = [undefined, 0, 1, 5, 12, 60];

    for (const dueCount of dueCases) {
      const dueRows = Array.from({ length: dueCount }, (_, i) =>
        makeDueRow(`d_${i}`, i),
      );
      for (const newCount of newCases) {
        const newRows = Array.from({ length: newCount }, (_, i) =>
          makeNewRow(`n_${i}`, i),
        );
        for (const newIntroducedToday of introducedCases) {
          for (const limit of limitCases) {
            const built = buildQueue({
              due: dueRows,
              newCards: newRows,
              newIntroducedToday,
              now: NOW,
              startOfToday: START_OF_TODAY,
              limit,
            });
            const preview = previewCounts({
              dueCount,
              newCount,
              newIntroducedToday,
              limit,
            });

            expect(preview.total).toBe(built.length);
            const builtDue = built.filter(c => c.introduced_at !== null).length;
            const builtNew = built.filter(c => c.introduced_at === null).length;
            expect(preview.due).toBe(builtDue);
            expect(preview.newCards).toBe(builtNew);
          }
        }
      }
    }
  });

  it('allows a fresh daily quota on the next calendar day', () => {
    // End of day 1: 15 already introduced today -> 0 left from 20 unintroduced cards
    const day1Remaining = previewCounts({
      dueCount: 0,
      newCount: 20,
      newIntroducedToday: 15,
    });
    expect(day1Remaining).toEqual({ due: 0, newCards: 0, total: 0 });

    // Day 2: newIntroducedToday resets to 0 for the new startOfDay -> 15 admitted again
    const day2Available = previewCounts({
      dueCount: 0,
      newCount: 20,
      newIntroducedToday: 0,
    });
    expect(day2Available).toEqual({ due: 0, newCards: 15, total: 15 });
  });
});

describe('cardToRow / rowToCard / toSchedState', () => {
  it('round-trips a Card cleanly and derives isNew from introducedAt', () => {
    const newCard: Card = {
      id: 'c1',
      subjectId: 's1',
      front: 'Front 1',
      back: 'Back 1',
      ease: 2.5,
      intervalDays: 0,
      reps: 0,
      lapses: 0,
      dueAt: NOW,
      introducedAt: null,
      lastReviewedAt: null,
      createdAt: NOW - 1000,
      updatedAt: NOW - 1000,
    };

    const row = cardToRow(newCard);
    expect(row.subject_id).toBe('s1');
    expect(rowToCard(row)).toEqual(newCard);
    expect(toSchedState(newCard).isNew).toBe(true);

    const introducedCard: Card = {
      ...newCard,
      introducedAt: NOW - DAY_MS,
      reps: 2,
      intervalDays: 4,
    };
    expect(toSchedState(introducedCard).isNew).toBe(false);
    expect(toSchedState(introducedCard).intervalDays).toBe(4);
  });
});

describe('formatReviewCountsSummary / formatNextDueText', () => {
  it('formats review counts header accurately', () => {
    expect(formatReviewCountsSummary(12, 3)).toBe('12 due - 3 new');
    expect(formatReviewCountsSummary(0, 6)).toBe('0 due - 6 new');
    expect(formatReviewCountsSummary(-2, 0)).toBe('0 due - 0 new');
  });

  it('formats upcoming due timestamps into friendly captions', () => {
    expect(
      formatNextDueText(null, NOW, END_OF_TODAY, END_OF_TOMORROW),
    ).toBeNull();

    // Minutes / hours within 12h (or same day)
    expect(
      formatNextDueText(
        NOW + 45 * MINUTE_MS,
        NOW,
        END_OF_TODAY,
        END_OF_TOMORROW,
      ),
    ).toBe('Next card in 45m');

    expect(
      formatNextDueText(NOW + 3 * HOUR_MS, NOW, END_OF_TODAY, END_OF_TOMORROW),
    ).toBe('Next card in 3h');

    // Tomorrow (beyond 12h and <= endOfTomorrow)
    expect(
      formatNextDueText(
        NOW + DAY_MS,
        NOW,
        END_OF_TODAY,
        END_OF_TOMORROW,
      ),
    ).toBe('Next card tomorrow');

    // Multi-day future
    expect(
      formatNextDueText(
        NOW + 3 * DAY_MS,
        NOW,
        END_OF_TODAY,
        END_OF_TOMORROW,
      ),
    ).toBe('Next card in 3d');
  });
});
