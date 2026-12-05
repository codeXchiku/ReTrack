import React, { useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { eventBus } from '@/core/events';
import { createFakeClock } from '@/core/time';
import {
  clearAllCards,
  createCard,
  recordReview,
  useCardsStore,
} from '@/features/cards';
import {
  clearSessions,
  insertSession,
  useSessionsStore,
} from '@/features/sessions';
import { useSubjectsStore, type Subject } from '@/features/subjects';
import { useStats, type StatsData } from '@/features/stats';

interface MockDbState {
  sessions: {
    id: string;
    subject_id: string | null;
    focused_secs: number;
    day: string;
  }[];
  cards: {
    id: string;
    subjectId: string;
    intervalDays: number;
  }[];
  reviewsCount: number;
  subjects: Subject[];
}

const mockState: MockDbState = {
  sessions: [],
  cards: [],
  reviewsCount: 0,
  subjects: [],
};

let mockCurrentNowMs = new Date(2026, 10, 11, 14, 0, 0).getTime(); // Wed Nov 11, 2026

jest.mock('@/features/sessions', () => {
  const actual = jest.requireActual('@/features/sessions');
  const { create } = require('zustand');

  const store = create(
    (
      set: (
        partial:
          | Partial<{
              todayFocusedSecs: number;
              streak: { current: number; best: number; todayQualified: boolean };
              revision: number;
              status: 'idle' | 'loading' | 'ready';
            }>
          | ((s: { revision: number }) => {
              todayFocusedSecs: number;
              streak: { current: number; best: number; todayQualified: boolean };
              revision: number;
              status: 'idle' | 'loading' | 'ready';
            }),
      ) => void,
    ) => ({
      todayFocusedSecs: 0,
      streak: { current: 0, best: 0, todayQualified: false },
      revision: 0,
      status: 'idle' as const,
      refresh: async () => {
        const totalsByDay: Record<string, number> = {};
        for (const s of mockState.sessions) {
          totalsByDay[s.day] = (totalsByDay[s.day] ?? 0) + s.focused_secs;
        }
        const { toDay: formatToDay } = require('@/core/time');
        const dayStr = formatToDay(mockCurrentNowMs);
        const streak = actual.computeStreaks(totalsByDay, dayStr);
        set(prev => ({
          todayFocusedSecs: totalsByDay[dayStr] ?? 0,
          streak,
          revision: prev.revision + 1,
          status: 'ready',
        }));
      },
    }),
  );

  return {
    ...actual,
    useSessionsStore: store,
    useStreak: () => store((s: { streak: unknown }) => s.streak),
    useDailyTotals: (rangeStart: string, rangeEnd: string) => {
      const revision = store((s: { revision: number }) => s.revision);
      const ReactModule = require('react');
      const [totals, setTotals] = ReactModule.useState({});
      ReactModule.useEffect(() => {
        const map: Record<string, number> = {};
        for (const s of mockState.sessions) {
          if (s.day >= rangeStart && s.day <= rangeEnd) {
            map[s.day] = (map[s.day] ?? 0) + s.focused_secs;
          }
        }
        setTotals(map);
      }, [rangeStart, rangeEnd, revision]);
      return totals;
    },
    useSubjectTotals: (rangeStart: string, rangeEnd: string) => {
      const revision = store((s: { revision: number }) => s.revision);
      const ReactModule = require('react');
      const [rows, setRows] = ReactModule.useState([]);
      ReactModule.useEffect(() => {
        const map = new Map<string | null, number>();
        for (const s of mockState.sessions) {
          if (s.day >= rangeStart && s.day <= rangeEnd) {
            map.set(
              s.subject_id,
              (map.get(s.subject_id) ?? 0) + s.focused_secs,
            );
          }
        }
        setRows(
          Array.from(map.entries())
            .map(([subjectId, secs]) => ({ subjectId, secs }))
            .sort((a, b) => b.secs - a.secs),
        );
      }, [rangeStart, rangeEnd, revision]);
      return rows;
    },
    getTotalFocusedSecs: async () =>
      mockState.sessions.reduce((sum, s) => sum + s.focused_secs, 0),
    getSessionCount: async () => mockState.sessions.length,
    insertSession: async (row: {
      id: string;
      subject_id: string | null;
      focused_secs: number;
      day: string;
    }) => {
      mockState.sessions.push({
        id: row.id,
        subject_id: row.subject_id,
        focused_secs: row.focused_secs,
        day: row.day,
      });
    },
    clearSessions: async () => {
      mockState.sessions = [];
    },
  };
});

jest.mock('@/features/cards', () => {
  const actual = jest.requireActual('@/features/cards');
  const { create } = require('zustand');

  const store = create(
    (
      set: (
        fn: (s: { revision: number }) => {
          stats: { total: number; mastered: number; reviewedToday: number };
          totalReviews: number;
          revision: number;
          status: 'idle' | 'loading' | 'ready';
        },
      ) => void,
    ) => ({
      countsBySubject: [],
      dueCount: 0,
      availableNewCount: 0,
      stats: { total: 0, mastered: 0, reviewedToday: 0 },
      totalReviews: 0,
      revision: 0,
      status: 'idle' as const,
      refresh: async () => {
        const total = mockState.cards.length;
        const mastered = mockState.cards.filter(
          c => c.intervalDays >= 21,
        ).length;
        set(prev => ({
          stats: { total, mastered, reviewedToday: 0 },
          totalReviews: mockState.reviewsCount,
          revision: prev.revision + 1,
          status: 'ready',
        }));
      },
    }),
  );

  return {
    ...actual,
    useCardsStore: store,
    useCardStats: () => store((s: { stats: unknown }) => s.stats),
    useTotalReviewsCount: () =>
      store((s: { totalReviews: number }) => s.totalReviews),
    createCard: async (input: { subjectId: string }) => {
      mockState.cards.push({
        id: `c_${mockState.cards.length + 1}`,
        subjectId: input.subjectId,
        intervalDays: 0,
      });
      return { ok: true, value: {} };
    },
    recordReview: async (input: {
      cardId: string;
      next: { intervalDays: number };
    }) => {
      mockState.reviewsCount += 1;
      const target = mockState.cards.find(c => c.id === input.cardId);
      if (target) {
        target.intervalDays = input.next.intervalDays;
      }
      return {};
    },
    clearAllCards: async () => {
      mockState.cards = [];
      mockState.reviewsCount = 0;
    },
  };
});

jest.mock('@/features/subjects', () => {
  const actual = jest.requireActual('@/features/subjects');
  const { create } = require('zustand');

  const store = create((set: (partial: { subjects: Subject[] }) => void) => ({
    subjects: [] as Subject[],
    status: 'ready' as const,
    load: async () => {
      set({ subjects: [...mockState.subjects] });
    },
    add: async (input: { name: string; color: string }) => {
      const sub: Subject = {
        id: `sub_${mockState.subjects.length + 1}`,
        name: input.name,
        color: input.color,
        sort_order: mockState.subjects.length,
        created_at: 1000,
      };
      mockState.subjects.push(sub);
      set({ subjects: [...mockState.subjects] });
      return { ok: true, value: sub };
    },
    remove: async (id: string) => {
      mockState.subjects = mockState.subjects.filter(s => s.id !== id);
      mockState.sessions = mockState.sessions.map(s =>
        s.subject_id === id ? { ...s, subject_id: null } : s,
      );
      set({ subjects: [...mockState.subjects] });
    },
  }));

  return {
    ...actual,
    useSubjectsStore: store,
    useSubjects: () => store((s: { subjects: Subject[] }) => s.subjects),
  };
});

jest.mock('@/core/theme', () => {
  const actual = jest.requireActual('@/core/theme');
  return {
    ...actual,
    useTheme: () => ({
      tokens: {
        colors: actual.darkPalette,
        spacing: actual.spacing,
        radii: actual.radii,
        typography: actual.typography,
        subjects: actual.subjectColors,
      },
      isDark: true,
      mode: 'dark',
      setMode: jest.fn(),
    }),
  };
});

async function flushPromises(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe('useStats hook', () => {
  let appStateListener: ((state: AppStateStatus) => void) | null = null;
  const appStateSpy = jest.spyOn(AppState, 'addEventListener').mockImplementation(
    (_event, handler) => {
      appStateListener = handler;
      return {
        remove: jest.fn(),
      } as unknown as ReturnType<typeof AppState.addEventListener>;
    },
  );

  beforeEach(async () => {
    jest.useFakeTimers();
    mockCurrentNowMs = new Date(2026, 10, 11, 14, 0, 0).getTime();
    appStateListener = null;
    await clearSessions();
    await clearAllCards();
    mockState.subjects = [];
    useSubjectsStore.setState({ subjects: [] });
    useSessionsStore.setState({
      todayFocusedSecs: 0,
      streak: { current: 0, best: 0, todayQualified: false },
      revision: 0,
      status: 'idle',
    });
    useCardsStore.setState({
      stats: { total: 0, mastered: 0, reviewedToday: 0 },
      totalReviews: 0,
      revision: 0,
      status: 'idle',
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(() => {
    appStateSpy.mockRestore();
  });

  it('starts in loading and resolves to empty when no sessions or reviews exist', async () => {
    const snapshots: StatsData[] = [];
    const clock = createFakeClock(mockCurrentNowMs);

    function Harness() {
      const data = useStats({ clock });
      useEffect(() => {
        snapshots.push(data);
      }, [data]);
      return null;
    }

    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      renderer = ReactTestRenderer.create(<Harness />);
    });

    expect(snapshots[0]!.status).toBe('loading');

    await act(async () => {
      await useSessionsStore.getState().refresh();
      await useCardsStore.getState().refresh();
      await flushPromises();
    });

    const latest = snapshots[snapshots.length - 1]!;
    expect(latest.status).toBe('empty');
    expect(latest.tiles).toEqual({
      cardsMastered: 0,
      bestStreak: 0,
      currentStreak: 0,
      totalFocusedSecs: 0,
      totalSessions: 0,
    });
    expect(latest.split).toEqual([]);
    expect(latest.weekTotalSecs).toBe(0);

    await act(async () => {
      renderer?.unmount();
    });
  });

  it('updates live on sessions/saved, cards/reviewed, subjects/changed, and clears back to empty', async () => {
    const clock = createFakeClock(mockCurrentNowMs);
    const addedSub = await useSubjectsStore
      .getState()
      .add({ name: 'Maths', color: '#FF0000' });
    const mathsId = addedSub.ok ? addedSub.value.id : 'sub_1';

    let latest!: StatsData;
    function Harness() {
      latest = useStats({ clock });
      return null;
    }

    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      renderer = ReactTestRenderer.create(<Harness />);
      await useSessionsStore.getState().refresh();
      await useCardsStore.getState().refresh();
      await flushPromises();
    });

    expect(latest.status).toBe('empty');

    // Add a card without reviewing: still empty
    await act(async () => {
      await createCard({ subjectId: mathsId, front: 'Q', back: 'A' });
      await useCardsStore.getState().refresh();
      await flushPromises();
    });
    expect(latest.status).toBe('empty');

    // Emit sessions/saved
    await act(async () => {
      await insertSession({
        id: 'sess-1',
        subject_id: mathsId,
        mode: 'countdown',
        planned_secs: 1200,
        focused_secs: 1200,
        started_at: mockCurrentNowMs - 1200_000,
        ended_at: mockCurrentNowMs,
        day: '2026-11-11',
        finished: 1,
      });
      await useSessionsStore.getState().refresh();
      eventBus.emit('sessions/saved', {
        sessionId: 'sess-1',
        day: '2026-11-11',
      });
      await flushPromises();
    });

    expect(latest.status).toBe('ready');
    expect(latest.weekTotalSecs).toBe(1200);
    expect(latest.tiles.totalFocusedSecs).toBe(1200);
    expect(latest.tiles.totalSessions).toBe(1);
    expect(latest.tiles.currentStreak).toBe(1);
    expect(latest.split).toHaveLength(1);
    expect(latest.split[0]!.name).toBe('Maths');

    // Emit cards/reviewed mastering a card
    await act(async () => {
      await recordReview({
        cardId: 'c_1',
        rating: 'easy',
        reviewedAt: mockCurrentNowMs,
        next: {
          ease: 2.5,
          intervalDays: 21,
          reps: 3,
          lapses: 0,
          dueAt: mockCurrentNowMs + 86_400_000,
        },
        intervalBefore: 7,
      });
      await useCardsStore.getState().refresh();
      eventBus.emit('cards/reviewed', { cardId: 'c_1', rating: 'easy' });
      await flushPromises();
    });

    expect(latest.tiles.cardsMastered).toBe(1);

    // Delete subject + emit subjects/changed -> split falls back to No subject
    await act(async () => {
      await useSubjectsStore.getState().remove(mathsId);
      eventBus.emit('subjects/changed', {});
      await useSessionsStore.getState().refresh();
      await flushPromises();
    });

    expect(latest.split).toHaveLength(1);
    expect(latest.split[0]!.name).toBe('No subject');

    // Clear all sessions & cards -> status returns to empty
    await act(async () => {
      await clearSessions();
      await clearAllCards();
      await useSessionsStore.getState().refresh();
      await useCardsStore.getState().refresh();
      await flushPromises();
    });

    expect(latest.status).toBe('empty');

    await act(async () => {
      renderer?.unmount();
    });
  });

  it('rolls over weekBars and streakGrid on calendar day change using injected clock and foreground', async () => {
    // Sunday Nov 15, 2026 23:59:50 local -> next day is Monday Nov 16, 2026 (new ISO week!)
    const sundayNightMs = new Date(2026, 10, 15, 23, 59, 50).getTime();
    mockCurrentNowMs = sundayNightMs;
    const clock = createFakeClock(sundayNightMs);

    await insertSession({
      id: 'sun-sess',
      subject_id: null,
      mode: 'countdown',
      planned_secs: 900,
      focused_secs: 900,
      started_at: sundayNightMs - 900_000,
      ended_at: sundayNightMs,
      day: '2026-11-15',
      finished: 1,
    });

    let latest!: StatsData;
    function Harness() {
      latest = useStats({ clock, dayCheckIntervalMs: 1000 });
      return null;
    }

    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      renderer = ReactTestRenderer.create(<Harness />);
      await useSessionsStore.getState().refresh();
      await useCardsStore.getState().refresh();
      await flushPromises();
    });

    // On Sunday Nov 15: current week ends on 2026-11-15 and has 900s
    expect(latest.weekBars[6]!.day).toBe('2026-11-15');
    expect(latest.weekBars[6]!.isToday).toBe(true);
    expect(latest.weekTotalSecs).toBe(900);

    // Advance clock across midnight into Monday Nov 16, 2026
    await act(async () => {
      const mondayMorningMs = sundayNightMs + 30_000;
      mockCurrentNowMs = mondayMorningMs;
      clock.set(mondayMorningMs);
      jest.advanceTimersByTime(1000);
      await useSessionsStore.getState().refresh();
      await flushPromises();
    });

    expect(latest.weekBars[0]!.day).toBe('2026-11-16');
    expect(latest.weekBars[0]!.isToday).toBe(true);
    expect(latest.weekBars[6]!.day).toBe('2026-11-22');
    expect(latest.weekTotalSecs).toBe(0);
    // Sunday Nov 15 now sits at last cell of row 2 in the 4-week streak grid
    expect(latest.grid[2]![6]!.day).toBe('2026-11-15');
    expect(latest.grid[2]![6]!.qualified).toBe(true);

    // Verify foreground transition triggers syncDay + refresh
    await act(async () => {
      const tuesdayMs = mockCurrentNowMs + 24 * 60 * 60 * 1000;
      mockCurrentNowMs = tuesdayMs;
      clock.set(tuesdayMs);
      appStateListener?.('active');
      await useSessionsStore.getState().refresh();
      await flushPromises();
    });

    expect(latest.weekBars[1]!.day).toBe('2026-11-17');
    expect(latest.weekBars[1]!.isToday).toBe(true);

    await act(async () => {
      renderer?.unmount();
    });
  });
});
