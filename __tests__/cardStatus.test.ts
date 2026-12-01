import { DAY_MS, RELEARN_MS } from '../src/features/cards/logic/scheduler';
import {
  appendCardPage,
  cardStatusKind,
  cardStatusLabel,
  formatSubjectCardCounts,
  hasMoreCards,
  SUBJECT_CARDS_PAGE_SIZE,
} from '../src/features/cards/logic/cardStatus';
import type { Card } from '../src/features/cards/logic/types';

// Local midnight + 10:00 AM, endOfToday = 23:59:59.999
const START_OF_DAY = 1_700_006_400_000;
const NOW = START_OF_DAY + 10 * 3_600_000;
const END_OF_TODAY = START_OF_DAY + DAY_MS - 1;

function makeCard(id: string, overrides: Partial<Card> = {}): Card {
  return {
    id,
    subjectId: 'subj_1',
    front: `Front ${id}`,
    back: `Back ${id}`,
    ease: 2.5,
    intervalDays: 0,
    reps: 0,
    lapses: 0,
    dueAt: NOW,
    introducedAt: null,
    lastReviewedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe('cardStatusLabel() & cardStatusKind()', () => {
  it('returns NEW when introducedAt is null even if dueAt is in the past', () => {
    const card = makeCard('c1', {
      introducedAt: null,
      dueAt: NOW - DAY_MS,
    });
    expect(cardStatusKind(card, NOW, END_OF_TODAY)).toBe('new');
    expect(cardStatusLabel(card, NOW, END_OF_TODAY)).toBe('NEW');
  });

  it('returns DUE when introduced and due today (including 10m relearn or endOfToday)', () => {
    const dueNow = makeCard('c2', {
      introducedAt: NOW - DAY_MS,
      dueAt: NOW,
    });
    const relearnToday = makeCard('c3', {
      introducedAt: NOW - DAY_MS,
      dueAt: NOW + RELEARN_MS,
    });
    const atEndOfToday = makeCard('c4', {
      introducedAt: NOW - DAY_MS,
      dueAt: END_OF_TODAY,
    });

    expect(cardStatusLabel(dueNow, NOW, END_OF_TODAY)).toBe('DUE');
    expect(cardStatusLabel(relearnToday, NOW, END_OF_TODAY)).toBe('DUE');
    expect(cardStatusLabel(atEndOfToday, NOW, END_OF_TODAY)).toBe('DUE');
  });

  it('returns DUE when overdue', () => {
    const overdue = makeCard('c5', {
      introducedAt: NOW - 5 * DAY_MS,
      dueAt: START_OF_DAY - 1,
    });
    expect(cardStatusKind(overdue, NOW, END_OF_TODAY)).toBe('due');
    expect(cardStatusLabel(overdue, NOW, END_OF_TODAY)).toBe('DUE');
  });

  it('returns compact "in ..." labels for upcoming due dates', () => {
    const inOneDay = makeCard('c6', {
      introducedAt: NOW,
      dueAt: NOW + DAY_MS,
    });
    const inThreeDays = makeCard('c7', {
      introducedAt: NOW,
      dueAt: NOW + 3 * DAY_MS,
    });
    const inTwoMonths = makeCard('c8', {
      introducedAt: NOW,
      dueAt: NOW + 60 * DAY_MS,
    });

    expect(cardStatusKind(inOneDay, NOW, END_OF_TODAY)).toBe('upcoming');
    expect(cardStatusLabel(inOneDay, NOW, END_OF_TODAY)).toBe('in 1d');
    expect(cardStatusLabel(inThreeDays, NOW, END_OF_TODAY)).toBe('in 3d');
    expect(cardStatusLabel(inTwoMonths, NOW, END_OF_TODAY)).toBe('in 2mo');
  });
});

describe('formatSubjectCardCounts()', () => {
  it('formats zero, singular, and due counts cleanly', () => {
    expect(formatSubjectCardCounts(0, 0)).toBe('0 cards');
    expect(formatSubjectCardCounts(1, 0)).toBe('1 card');
    expect(formatSubjectCardCounts(5, 0)).toBe('5 cards');
    expect(formatSubjectCardCounts(48, 5)).toBe('48 cards  |  5 due');
    expect(formatSubjectCardCounts(1, 1)).toBe('1 card  |  1 due');
  });
});

describe('paging helpers', () => {
  it('appendCardPage merges pages without duplicating ids and without mutating inputs', () => {
    const page1 = [makeCard('c1'), makeCard('c2')];
    const page2 = [makeCard('c2'), makeCard('c3'), makeCard('c4')];
    const snapshot = [...page1];

    const merged = appendCardPage(page1, page2);

    expect(page1).toEqual(snapshot);
    expect(merged.map(c => c.id)).toEqual(['c1', 'c2', 'c3', 'c4']);
    expect(appendCardPage(page1, []).map(c => c.id)).toEqual(['c1', 'c2']);
  });

  it('hasMoreCards reflects exact page size boundary', () => {
    expect(SUBJECT_CARDS_PAGE_SIZE).toBe(30);
    expect(hasMoreCards(0)).toBe(false);
    expect(hasMoreCards(29)).toBe(false);
    expect(hasMoreCards(30)).toBe(true);
    expect(hasMoreCards(5, 5)).toBe(true);
    expect(hasMoreCards(4, 5)).toBe(false);
  });
});
