/**
 * Public API for the stats feature.
 * All other features import ONLY from this file.
 */

export {
  formatStatsDuration,
  getWeekStartDay,
  streakGrid,
  subjectSplit,
  weekBars,
  weekTotalSecs,
  type StreakGridCell,
  type SubjectMeta,
  type SubjectSplitInputRow,
  type SubjectSplitSegment,
  type WeekBar,
  type WeekDayLabel,
} from './logic/aggregate';

export {
  useStats,
  type StatsData,
  type StatsStatus,
  type StatsTiles,
  type UseStatsOptions,
} from './hooks/useStats';
