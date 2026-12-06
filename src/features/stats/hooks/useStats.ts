import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { eventBus } from '@/core/events';
import { useTheme } from '@/core/theme';
import { addDays, type Clock, systemClock, today } from '@/core/time';
import {
  useCardsStore,
  useCardStats,
  useTotalReviewsCount,
} from '@/features/cards';
import {
  getSessionCount,
  getTotalFocusedSecs,
  STREAK_MIN_SECS,
  useDailyTotals,
  useSessionsStore,
  useStreak,
  useSubjectTotals,
} from '@/features/sessions';
import { useSubjects } from '@/features/subjects';
import {
  getWeekStartDay,
  streakGrid,
  type StreakGridCell,
  subjectSplit,
  type SubjectMeta,
  type SubjectSplitSegment,
  weekBars,
  type WeekBar,
  weekTotalSecs,
} from '../logic/aggregate';

const DAY_ROLLOVER_CHECK_MS = 30_000;

export type StatsStatus = 'loading' | 'ready' | 'empty';

export interface StatsTiles {
  cardsMastered: number;
  bestStreak: number;
  currentStreak: number;
  totalFocusedSecs: number;
  totalSessions: number;
}

export interface StatsData {
  status: StatsStatus;
  weekBars: WeekBar[];
  weekTotalSecs: number;
  split: SubjectSplitSegment[];
  grid: StreakGridCell[][];
  tiles: StatsTiles;
}

export interface UseStatsOptions {
  clock?: Clock;
  dayCheckIntervalMs?: number;
}

/**
 * Combines sessions, cards, and subjects public APIs into UI-ready stats.
 * Automatically updates on session saves, card reviews, subject changes,
 * app foreground transitions, and calendar day changes.
 */
export function useStats(options: UseStatsOptions = {}): StatsData {
  const clock = options.clock ?? systemClock;
  const dayCheckIntervalMs =
    options.dayCheckIntervalMs ?? DAY_ROLLOVER_CHECK_MS;

  const { tokens } = useTheme();
  const [todayStr, setTodayStr] = useState<string>(() => today(clock));
  const [refreshTick, setRefreshTick] = useState(0);

  const weekMonday = useMemo(() => getWeekStartDay(todayStr), [todayStr]);
  const weekSunday = useMemo(() => addDays(weekMonday, 6), [weekMonday]);
  const fourWeekStart = useMemo(() => addDays(weekMonday, -21), [weekMonday]);

  const dailyTotals = useDailyTotals(fourWeekStart, weekSunday);
  const subjectTotals = useSubjectTotals(weekMonday, weekSunday);
  const streak = useStreak();
  const cardStats = useCardStats();
  const totalReviews = useTotalReviewsCount();
  const subjects = useSubjects();

  const sessionsStatus = useSessionsStore(s => s.status);
  const sessionsRevision = useSessionsStore(s => s.revision);
  const cardsStatus = useCardsStore(s => s.status);
  const cardsRevision = useCardsStore(s => s.revision);

  const [totalsState, setTotalsState] = useState<{
    loaded: boolean;
    totalFocusedSecs: number;
    totalSessions: number;
  }>({
    loaded: false,
    totalFocusedSecs: 0,
    totalSessions: 0,
  });

  useEffect(() => {
    const syncDay = () => {
      const nextDay = today(clock);
      setTodayStr(prev => (prev === nextDay ? prev : nextDay));
    };

    const unsubSaved = eventBus.on('sessions/saved', () => {
      syncDay();
      setRefreshTick(t => t + 1);
    });
    const unsubReviewed = eventBus.on('cards/reviewed', () => {
      syncDay();
      setRefreshTick(t => t + 1);
    });
    const unsubSubjects = eventBus.on('subjects/changed', () => {
      setRefreshTick(t => t + 1);
    });
    const unsubRestored = eventBus.on('backup/restored', () => {
      syncDay();
      setRefreshTick(t => t + 1);
    });

    const appStateSub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        syncDay();
        setRefreshTick(t => t + 1);
      }
    });

    const timerId = setInterval(syncDay, dayCheckIntervalMs);

    return () => {
      unsubSaved();
      unsubReviewed();
      unsubSubjects();
      unsubRestored();
      appStateSub.remove();
      clearInterval(timerId);
    };
  }, [clock, dayCheckIntervalMs]);

  useEffect(() => {
    let active = true;

    Promise.all([getTotalFocusedSecs(), getSessionCount()])
      .then(([focusedSecs, sessionCount]) => {
        if (active) {
          setTotalsState({
            loaded: true,
            totalFocusedSecs: focusedSecs,
            totalSessions: sessionCount,
          });
        }
      })
      .catch(() => {
        if (active) {
          setTotalsState(prev => ({
            loaded: true,
            totalFocusedSecs: prev.totalFocusedSecs,
            totalSessions: prev.totalSessions,
          }));
        }
      });

    return () => {
      active = false;
    };
  }, [sessionsRevision, todayStr, refreshTick]);

  const subjectsById = useMemo(() => {
    const map: Record<string, SubjectMeta> = {};
    for (const subject of subjects) {
      map[subject.id] = { name: subject.name, color: subject.color };
    }
    return map;
  }, [subjects]);

  const computedWeekBars = useMemo(
    () => weekBars(dailyTotals, todayStr),
    [dailyTotals, todayStr],
  );

  const computedWeekTotalSecs = useMemo(
    () => weekTotalSecs(computedWeekBars),
    [computedWeekBars],
  );

  const computedSplit = useMemo(
    () =>
      subjectSplit(
        subjectTotals,
        subjectsById,
        4,
        tokens.colors.textMuted,
      ),
    [subjectTotals, subjectsById, tokens.colors.textMuted],
  );

  const computedGrid = useMemo(
    () => streakGrid(dailyTotals, todayStr, 4, STREAK_MIN_SECS),
    [dailyTotals, todayStr],
  );

  const storesReady =
    (sessionsStatus === 'ready' || sessionsRevision > 0) &&
    (cardsStatus === 'ready' || cardsRevision > 0);
  const isReady = storesReady && totalsState.loaded;
  const hasAnyReviews = totalReviews > 0 || cardStats.reviewedToday > 0;
  const isEmpty = totalsState.totalSessions === 0 && !hasAnyReviews;

  const status: StatsStatus = !isReady
    ? 'loading'
    : isEmpty
      ? 'empty'
      : 'ready';

  return {
    status,
    weekBars: computedWeekBars,
    weekTotalSecs: computedWeekTotalSecs,
    split: computedSplit,
    grid: computedGrid,
    tiles: {
      cardsMastered: cardStats.mastered,
      bestStreak: streak.best,
      currentStreak: streak.current,
      totalFocusedSecs: totalsState.totalFocusedSecs,
      totalSessions: totalsState.totalSessions,
    },
  };
}
