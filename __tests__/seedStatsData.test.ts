import { addDays, toDay } from '@/core/time';
import { computeStreaks, type SessionRow } from '@/features/sessions';
import { streakGrid, weekBars, weekTotalSecs } from '@/features/stats';
import {
  assertDevEnvironment,
  clearStatsTestData,
  STATS_SEED_SCHEDULE,
  seedStatsSessions,
} from '../src/dev/seedStatsData';

jest.mock('@/features/sessions', () => {
  const actual = jest.requireActual('@/features/sessions');
  return {
    ...actual,
    clearSessions: jest.fn(async () => {}),
    insertSession: jest.fn(async () => {}),
    useSessionsStore: {
      getState: () => ({
        refresh: jest.fn(async () => {}),
      }),
    },
  };
});

jest.mock('@/features/cards', () => {
  const actual = jest.requireActual('@/features/cards');
  return {
    ...actual,
    clearAllCards: jest.fn(async () => {}),
    useCardsStore: {
      getState: () => ({
        refresh: jest.fn(async () => {}),
      }),
    },
  };
});

jest.mock('@/features/subjects', () => {
  const actual = jest.requireActual('@/features/subjects');
  const subjects = [
    { id: 's1', name: 'Maths', color: '#FF4B3E', sortOrder: 0, createdAt: 1 },
    { id: 's2', name: 'Physics', color: '#3A6FF7', sortOrder: 1, createdAt: 2 },
    {
      id: 's3',
      name: 'Chemistry',
      color: '#2EC4B6',
      sortOrder: 2,
      createdAt: 3,
    },
    { id: 's4', name: 'Biology', color: '#FFD23F', sortOrder: 3, createdAt: 4 },
    { id: 's5', name: 'History', color: '#8C90B5', sortOrder: 4, createdAt: 5 },
  ];
  return {
    ...actual,
    useSubjectsStore: {
      getState: () => ({
        subjects,
        status: 'ready',
        load: jest.fn(async () => {}),
        add: jest.fn(async () => ({ ok: true, value: subjects[0] })),
      }),
    },
  };
});

describe('seedStatsData dev helper', () => {
  it('refuses to run in release builds (__DEV__ === false)', async () => {
    const g = globalThis as unknown as { __DEV__: boolean };
    const prevDev = g.__DEV__;
    g.__DEV__ = false;

    try {
      expect(() => assertDevEnvironment()).toThrow(
        /dev-only and disabled in release builds/,
      );
      await expect(seedStatsSessions()).rejects.toThrow(
        /dev-only and disabled in release builds/,
      );
      await expect(clearStatsTestData()).rejects.toThrow(
        /dev-only and disabled in release builds/,
      );
    } finally {
      g.__DEV__ = prevDev;
    }
  });

  it('produces exact deterministic 30-day totals and streaks', async () => {
    const fixedNow = new Date(2026, 11, 5, 14, 0, 0).getTime(); // Sat Dec 5, 2026
    const todayStr = toDay(fixedNow);

    const sessions = jest.requireMock('@/features/sessions') as {
      insertSession: jest.Mock<Promise<void>, [SessionRow]>;
      clearSessions: jest.Mock<Promise<void>, []>;
    };
    sessions.insertSession.mockClear();
    sessions.clearSessions.mockClear();

    const result = await seedStatsSessions(fixedNow);

    expect(sessions.clearSessions).toHaveBeenCalledTimes(1);
    expect(result.sessionsInserted).toBe(27);
    expect(result.totalSeededSecs).toBe(36120);
    expect(sessions.insertSession).toHaveBeenCalledTimes(27);

    // Reconstruct totalsByDay from the inserted rows and verify exact math
    const totalsByDay: Record<string, number> = {};
    for (const [row] of sessions.insertSession.mock.calls) {
      totalsByDay[row.day] = (totalsByDay[row.day] ?? 0) + row.focused_secs;
    }

    const streak = computeStreaks(totalsByDay, todayStr);
    expect(streak.current).toBe(3);
    expect(streak.best).toBe(6);
    expect(streak.todayQualified).toBe(true);

    // Saturday Dec 5, 2026: Mon Nov 30 (900) .. Sat Dec 5 (1800) = 8100s
    const bars = weekBars(totalsByDay, todayStr);
    expect(weekTotalSecs(bars)).toBe(8100);
    expect(bars.map(b => b.secs)).toEqual([900, 1500, 300, 1200, 2400, 1800, 0]);

    // 4-week grid spans 28 days (Nov 9 .. Dec 6)
    const grid = streakGrid(totalsByDay, todayStr, 4);
    expect(grid[0]![0]!.day).toBe(addDays('2026-11-30', -21));
    expect(grid[3]![5]!.isToday).toBe(true);
    expect(grid[3]![6]!.isFuture).toBe(true);

    expect(STATS_SEED_SCHEDULE).toHaveLength(30);
  });
});
