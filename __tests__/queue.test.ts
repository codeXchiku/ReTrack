import { DAY_MS, START_EASE } from '../src/features/cards/logic/scheduler';
import {
  buildQueue,
  dailyNewLimit,
  requeueForgotten,
  sessionSummary,
} from '../src/features/cards/logic/queue';
import type { CardRow } from '../src/features/cards/logic/types';

const START_OF_TODAY = 1_700_006_400_000;
const NOW = START_OF_TODAY + 10 * 3_600_000;

function makeCardRow(
  id: string,
  overrides: Partial<CardRow> = {},
): CardRow {
  return {
    id,
    subject_id: 'subj_1',
    front: `Front ${id}`,
    back: `Back ${id}`,
    ease: START_EASE,
    interval_days: 1,
    reps: 1,
    lapses: 0,
    due_at: START_OF_TODAY,
    introduced_at: START_OF_TODAY - DAY_MS,
    last_reviewed_at: START_OF_TODAY - DAY_MS,
    created_at: START_OF_TODAY - 2 * DAY_MS,
    updated_at: START_OF_TODAY - DAY_MS,
    ...overrides,
  };
}

function makeNewRow(id: string, createdAt: number): CardRow {
  return makeCardRow(id, {
    interval_days: 0,
    reps: 0,
    due_at: createdAt,
    introduced_at: null,
    last_reviewed_at: null,
    created_at: createdAt,
    updated_at: createdAt,
  });
}

describe('dailyNewLimit()', () => {
  it('enforces exact threshold boundaries', () => {
    expect(dailyNewLimit(0)).toBe(15);
    expect(dailyNewLimit(30)).toBe(15);
    expect(dailyNewLimit(31)).toBe(10);
    expect(dailyNewLimit(50)).toBe(10);
    expect(dailyNewLimit(51)).toBe(5);
    expect(dailyNewLimit(100)).toBe(5);
    expect(dailyNewLimit(101)).toBe(0);
    expect(dailyNewLimit(250)).toBe(0);
  });
});

describe('buildQueue()', () => {
  it('orders overdue ascending, then due today ascending, then new cards by created_at ascending', () => {
    const dueTodayLater = makeCardRow('today_late', {
      due_at: START_OF_TODAY + 5_000,
    });
    const dueTodayExact = makeCardRow('today_exact', {
      due_at: START_OF_TODAY,
    });
    const overdueNewer = makeCardRow('overdue_2', {
      due_at: START_OF_TODAY - 1_000,
    });
    const overdueOlder = makeCardRow('overdue_1', {
      due_at: START_OF_TODAY - DAY_MS,
    });

    const newLater = makeNewRow('new_2', START_OF_TODAY - 100);
    const newEarlier = makeNewRow('new_1', START_OF_TODAY - 500);

    const dueInput = [dueTodayLater, overdueNewer, dueTodayExact, overdueOlder];
    const newInput = [newLater, newEarlier];

    const queue = buildQueue({
      due: dueInput,
      newCards: newInput,
      newIntroducedToday: 0,
      now: NOW,
      startOfToday: START_OF_TODAY,
    });

    expect(queue.map(c => c.id)).toEqual([
      'overdue_1',
      'overdue_2',
      'today_exact',
      'today_late',
      'new_1',
      'new_2',
    ]);
    // Input arrays were not mutated
    expect(dueInput[0]?.id).toBe('today_late');
    expect(newInput[0]?.id).toBe('new_2');
  });

  it('caps new cards using dailyNewLimit(due.length) - newIntroducedToday', () => {
    const due = Array.from({ length: 10 }, (_, idx) =>
      makeCardRow(`due_${idx}`, { due_at: START_OF_TODAY + idx }),
    );
    const newCards = Array.from({ length: 20 }, (_, idx) =>
      makeNewRow(`new_${idx}`, START_OF_TODAY + idx),
    );

    const qWith10 = buildQueue({
      due,
      newCards,
      newIntroducedToday: 10,
      now: NOW,
      startOfToday: START_OF_TODAY,
    });
    // dailyNewLimit(10) = 15 -> remaining quota = 5
    expect(qWith10.length).toBe(15);
    expect(qWith10.slice(10).map(c => c.id)).toEqual([
      'new_0',
      'new_1',
      'new_2',
      'new_3',
      'new_4',
    ]);

    const qWith15 = buildQueue({
      due,
      newCards,
      newIntroducedToday: 15,
      now: NOW,
      startOfToday: START_OF_TODAY,
    });
    expect(qWith15.length).toBe(10);
    expect(qWith15.every(c => c.introduced_at !== null)).toBe(true);
  });

  it('drops new cards completely when due > 100', () => {
    const due = Array.from({ length: 101 }, (_, idx) =>
      makeCardRow(`due_${idx}`, { due_at: START_OF_TODAY + idx }),
    );
    const newCards = [makeNewRow('new_1', START_OF_TODAY)];

    const q = buildQueue({
      due,
      newCards,
      newIntroducedToday: 0,
      now: NOW,
      startOfToday: START_OF_TODAY,
    });
    expect(q).toHaveLength(101);
  });

  it('respects the optional limit parameter (due cards first)', () => {
    const due = [
      makeCardRow('overdue_1', { due_at: START_OF_TODAY - 10 }),
      makeCardRow('today_1', { due_at: START_OF_TODAY + 10 }),
      makeCardRow('today_2', { due_at: START_OF_TODAY + 20 }),
    ];
    const newCards = [makeNewRow('new_1', START_OF_TODAY)];

    expect(
      buildQueue({
        due,
        newCards,
        newIntroducedToday: 0,
        now: NOW,
        startOfToday: START_OF_TODAY,
        limit: 2,
      }).map(c => c.id),
    ).toEqual(['overdue_1', 'today_1']);

    expect(
      buildQueue({
        due,
        newCards,
        newIntroducedToday: 0,
        now: NOW,
        startOfToday: START_OF_TODAY,
        limit: 0,
      }),
    ).toEqual([]);
  });

  it('handles empty due and new inputs', () => {
    expect(
      buildQueue({
        due: [],
        newCards: [],
        newIntroducedToday: 0,
        now: NOW,
        startOfToday: START_OF_TODAY,
      }),
    ).toEqual([]);
  });
});

describe('requeueForgotten()', () => {
  it('inserts forgotten card 5 positions later without mutating original array', () => {
    const first = makeCardRow('c0');
    const cards = [first, ...['c1', 'c2', 'c3', 'c4', 'c5', 'c6'].map(id => makeCardRow(id))];
    const snapshot = [...cards];

    const updated = requeueForgotten(cards, 0, first);

    expect(cards).toEqual(snapshot);
    expect(updated.map(c => c.id)).toEqual([
      'c0',
      'c1',
      'c2',
      'c3',
      'c4',
      'c0',
      'c5',
      'c6',
    ]);
  });

  it('appends to the end when fewer than 5 positions remain', () => {
    const first = makeCardRow('c0');
    const shortQueue = [first, makeCardRow('c1'), makeCardRow('c2')];
    const updated = requeueForgotten(shortQueue, 0, first);
    expect(updated.map(c => c.id)).toEqual(['c0', 'c1', 'c2', 'c0']);

    const third = makeCardRow('c2');
    const exactTail = [
      makeCardRow('c0'),
      makeCardRow('c1'),
      third,
      makeCardRow('c3'),
      makeCardRow('c4'),
      makeCardRow('c5'),
    ];
    const updatedFrom2 = requeueForgotten(exactTail, 2, third);
    expect(updatedFrom2.map(c => c.id)).toEqual([
      'c0',
      'c1',
      'c2',
      'c3',
      'c4',
      'c5',
      'c2',
    ]);
  });
});

describe('sessionSummary()', () => {
  it('returns zero totals and 0% accuracy when empty', () => {
    expect(sessionSummary([])).toEqual({
      total: 0,
      forgot: 0,
      hard: 0,
      easy: 0,
      accuracyPct: 0,
    });
  });

  it('counts ratings and rounds accuracy percentage', () => {
    expect(sessionSummary(['forgot', 'hard', 'easy'])).toEqual({
      total: 3,
      forgot: 1,
      hard: 1,
      easy: 1,
      accuracyPct: 67,
    });
    expect(sessionSummary(['forgot', 'forgot'])).toEqual({
      total: 2,
      forgot: 2,
      hard: 0,
      easy: 0,
      accuracyPct: 0,
    });
    expect(sessionSummary(['easy', 'hard'])).toEqual({
      total: 2,
      forgot: 0,
      hard: 1,
      easy: 1,
      accuracyPct: 100,
    });
  });
});
