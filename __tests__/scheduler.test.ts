import {
  DAY_MS,
  formatInterval,
  isMastered,
  MASTERED_INTERVAL_DAYS,
  MAX_EASE,
  MIN_EASE,
  MINUTE_MS,
  previewIntervals,
  RELEARN_MS,
  schedule,
  START_EASE,
  type Rating,
  type SchedState,
} from '../src/features/cards/logic/scheduler';

const NOW = 1_700_000_000_000;

function makeState(overrides: Partial<SchedState> = {}): SchedState {
  return {
    ease: START_EASE,
    intervalDays: 0,
    reps: 0,
    lapses: 0,
    dueAt: NOW,
    isNew: true,
    ...overrides,
  };
}

describe('schedule()', () => {
  test.each<{
    name: string;
    card: SchedState;
    rating: Rating;
    expected: {
      reps: number;
      lapses: number;
      intervalDays: number;
      ease: number;
      dueAt: number;
    };
  }>([
    {
      name: 'new card forgot (no lapse counted, 10m relearn, ease -0.20)',
      card: makeState({ isNew: true, reps: 0, lapses: 0, intervalDays: 0 }),
      rating: 'forgot',
      expected: {
        reps: 0,
        lapses: 0,
        intervalDays: 1,
        ease: 2.3,
        dueAt: NOW + RELEARN_MS,
      },
    },
    {
      name: 'new card hard (interval 1d, ease -0.15, reps = 1)',
      card: makeState({ isNew: true, reps: 0, intervalDays: 0 }),
      rating: 'hard',
      expected: {
        reps: 1,
        lapses: 0,
        intervalDays: 1,
        ease: 2.35,
        dueAt: NOW + DAY_MS,
      },
    },
    {
      name: 'new card easy (interval 3d, ease +0.15, reps = 1)',
      card: makeState({ isNew: true, reps: 0, intervalDays: 0 }),
      rating: 'easy',
      expected: {
        reps: 1,
        lapses: 0,
        intervalDays: 3,
        ease: 2.65,
        dueAt: NOW + 3 * DAY_MS,
      },
    },
    {
      name: 'second review hard at interval 1 -> 2d',
      card: makeState({ isNew: false, reps: 1, intervalDays: 1, ease: 2.5 }),
      rating: 'hard',
      expected: {
        reps: 2,
        lapses: 0,
        intervalDays: 2,
        ease: 2.35,
        dueAt: NOW + 2 * DAY_MS,
      },
    },
    {
      name: 'second review easy at interval 1 -> 3d (max(hard+1=3, round(1*2.5)=3))',
      card: makeState({ isNew: false, reps: 1, intervalDays: 1, ease: 2.5 }),
      rating: 'easy',
      expected: {
        reps: 2,
        lapses: 0,
        intervalDays: 3,
        ease: 2.65,
        dueAt: NOW + 3 * DAY_MS,
      },
    },
    {
      name: 'review hard at interval 3 -> 4d',
      card: makeState({ isNew: false, reps: 1, intervalDays: 3, ease: 2.5 }),
      rating: 'hard',
      expected: {
        reps: 2,
        lapses: 0,
        intervalDays: 4,
        ease: 2.35,
        dueAt: NOW + 4 * DAY_MS,
      },
    },
    {
      name: 'review easy at interval 3 -> 8d (round(3*2.5)=8 using ease BEFORE +0.15)',
      card: makeState({ isNew: false, reps: 1, intervalDays: 3, ease: 2.5 }),
      rating: 'easy',
      expected: {
        reps: 2,
        lapses: 0,
        intervalDays: 8,
        ease: 2.65,
        dueAt: NOW + 8 * DAY_MS,
      },
    },
    {
      name: 'review hard at interval 10 -> 12d',
      card: makeState({ isNew: false, reps: 2, intervalDays: 10, ease: 2.5 }),
      rating: 'hard',
      expected: {
        reps: 3,
        lapses: 0,
        intervalDays: 12,
        ease: 2.35,
        dueAt: NOW + 12 * DAY_MS,
      },
    },
    {
      name: 'review easy at interval 10 -> 25d',
      card: makeState({ isNew: false, reps: 2, intervalDays: 10, ease: 2.5 }),
      rating: 'easy',
      expected: {
        reps: 3,
        lapses: 0,
        intervalDays: 25,
        ease: 2.65,
        dueAt: NOW + 25 * DAY_MS,
      },
    },
    {
      name: 'review hard at interval 30 -> 36d',
      card: makeState({ isNew: false, reps: 4, intervalDays: 30, ease: 2.5 }),
      rating: 'hard',
      expected: {
        reps: 5,
        lapses: 0,
        intervalDays: 36,
        ease: 2.35,
        dueAt: NOW + 36 * DAY_MS,
      },
    },
    {
      name: 'review easy at interval 30 -> 75d',
      card: makeState({ isNew: false, reps: 4, intervalDays: 30, ease: 2.5 }),
      rating: 'easy',
      expected: {
        reps: 5,
        lapses: 0,
        intervalDays: 75,
        ease: 2.65,
        dueAt: NOW + 75 * DAY_MS,
      },
    },
    {
      name: 'forgot after long interval resets reps to 0, interval to 1, increments lapses',
      card: makeState({
        isNew: false,
        reps: 5,
        lapses: 2,
        intervalDays: 45,
        ease: 2.5,
      }),
      rating: 'forgot',
      expected: {
        reps: 0,
        lapses: 3,
        intervalDays: 1,
        ease: 2.3,
        dueAt: NOW + RELEARN_MS,
      },
    },
  ])('$name', ({ card, rating, expected }) => {
    const snapshot = { ...card };
    const result = schedule(card, rating, NOW);
    expect(result).toEqual(expected);
    expect(card).toEqual(snapshot);
  });

  it('uses ease BEFORE update when computing easy interval and caps ease at 3.0', () => {
    const nearCap = makeState({
      isNew: false,
      reps: 3,
      intervalDays: 10,
      ease: 2.9,
    });
    const res = schedule(nearCap, 'easy', NOW);
    expect(res.intervalDays).toBe(29); // round(10 * 2.9) = 29, NOT 30
    expect(res.ease).toBe(MAX_EASE);

    const atCap = makeState({
      isNew: false,
      reps: 4,
      intervalDays: 29,
      ease: MAX_EASE,
    });
    const resAtCap = schedule(atCap, 'easy', NOW);
    expect(resAtCap.ease).toBe(MAX_EASE);
    expect(resAtCap.intervalDays).toBe(87);
  });

  it('enforces MIN_EASE floor of 1.3 after repeated forgets and hard reviews', () => {
    let state = makeState({ isNew: false, reps: 2, intervalDays: 10 });
    for (let i = 0; i < 12; i += 1) {
      const next = schedule(state, 'forgot', NOW + i * RELEARN_MS);
      expect(next.ease).toBeGreaterThanOrEqual(MIN_EASE);
      state = { ...next, isNew: false };
    }
    expect(state.ease).toBe(MIN_EASE);

    const hardAtFloor = schedule(state, 'hard', NOW);
    expect(hardAtFloor.ease).toBe(MIN_EASE);
  });

  it('always yields hard > prevInterval (once introduced/reps > 0) and easy > hard', () => {
    const intervals = [1, 2, 3, 5, 10, 30, 100];
    const eases = [MIN_EASE, 1.5, 2.0, START_EASE, MAX_EASE];
    for (const intervalDays of intervals) {
      for (const ease of eases) {
        const state = makeState({
          isNew: false,
          reps: 2,
          intervalDays,
          ease,
        });
        const hard = schedule(state, 'hard', NOW);
        const easy = schedule(state, 'easy', NOW);
        expect(hard.intervalDays).toBeGreaterThan(intervalDays);
        expect(easy.intervalDays).toBeGreaterThan(hard.intervalDays);
      }
    }
  });

  it('simulation: 8 consecutive easy reviews follow 3 and strictly increase', () => {
    let state = makeState({ isNew: true });
    let now = NOW;
    const intervals: number[] = [];

    let prevInterval = 0;
    for (let i = 0; i < 8; i += 1) {
      const res = schedule(state, 'easy', now);
      intervals.push(res.intervalDays);
      if (i > 0) {
        expect(res.intervalDays).toBeGreaterThan(prevInterval);
      }
      prevInterval = res.intervalDays;
      now = res.dueAt;
      state = { ...res, isNew: false };
    }

    expect(intervals[0]).toBe(3);
    expect(state.ease).toBe(MAX_EASE);
    expect(state.reps).toBe(8);
  });

  it('simulation: alternating forgot and easy never produces NaN or Infinity', () => {
    let state = makeState({ isNew: true });
    let now = NOW;
    let expectedLapses = 0;

    for (let i = 0; i < 20; i += 1) {
      const rating: Rating = i % 2 === 0 ? 'forgot' : 'easy';
      const wasNew = state.isNew;
      const res = schedule(state, rating, now);

      if (rating === 'forgot' && !wasNew) {
        expectedLapses += 1;
      }

      expect(Number.isFinite(res.ease)).toBe(true);
      expect(Number.isFinite(res.intervalDays)).toBe(true);
      expect(Number.isFinite(res.dueAt)).toBe(true);
      expect(res.lapses).toBe(expectedLapses);

      now = res.dueAt;
      state = { ...res, isNew: false };
    }
  });
});

describe('formatInterval() & previewIntervals()', () => {
  it('formats boundary intervals accurately', () => {
    expect(formatInterval(10 * MINUTE_MS)).toBe('10m');
    expect(formatInterval(59 * MINUTE_MS)).toBe('59m');
    expect(formatInterval(60 * MINUTE_MS)).toBe('1h');

    expect(formatInterval(23 * 60 * MINUTE_MS)).toBe('23h');
    expect(formatInterval(24 * 60 * MINUTE_MS)).toBe('1d');

    expect(formatInterval(29 * DAY_MS)).toBe('29d');
    expect(formatInterval(30 * DAY_MS)).toBe('1mo');

    expect(formatInterval(364 * DAY_MS)).toBe('12mo');
    expect(formatInterval(365 * DAY_MS)).toBe('1y');
    expect(formatInterval(548 * DAY_MS)).toBe('1.5y');
    expect(formatInterval(730 * DAY_MS)).toBe('2y');
  });

  it('computes button previews from real schedule() results', () => {
    expect(previewIntervals(makeState({ isNew: true }), NOW)).toEqual({
      forgot: '10m',
      hard: '1d',
      easy: '3d',
    });

    expect(
      previewIntervals(
        makeState({
          isNew: false,
          reps: 4,
          intervalDays: 30,
          ease: 2.5,
        }),
        NOW,
      ),
    ).toEqual({
      forgot: '10m',
      hard: '1mo', // 36d -> round(36/30) = 1mo
      easy: '3mo', // 75d -> round(75/30) = 3mo
    });

    expect(
      previewIntervals(
        makeState({
          isNew: false,
          reps: 6,
          intervalDays: 180,
          ease: 2.5,
        }),
        NOW,
      ),
    ).toEqual({
      forgot: '10m',
      hard: '7mo', // 216d -> round(216/30) = 7mo
      easy: '1.2y', // 450d -> round(450/365 * 10)/10 = 1.2y
    });
  });

  it('checks isMastered threshold', () => {
    expect(isMastered(0)).toBe(false);
    expect(isMastered(MASTERED_INTERVAL_DAYS - 1)).toBe(false);
    expect(isMastered(MASTERED_INTERVAL_DAYS)).toBe(true);
    expect(isMastered(MASTERED_INTERVAL_DAYS + 10)).toBe(true);
  });
});
