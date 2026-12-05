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
  BAR_CHART_HEIGHT,
  buildBarAccessibilityLabel,
  buildWeekBarGeometries,
  buildWeekChartAccessibilityLabel,
  computeBarHeight,
  formatBarTooltip,
  formatExactTooltipDuration,
  formatSplitPercent,
  formatSpokenDuration,
  FUTURE_STUB_HEIGHT,
  getWeekdayName,
  MIN_NON_ZERO_BAR_HEIGHT,
  type BarVisualRole,
  type WeekBarGeometry,
} from './logic/chartGeometry';

export {
  useStats,
  type StatsData,
  type StatsStatus,
  type StatsTiles,
  type UseStatsOptions,
} from './hooks/useStats';

export {
  WeekBarChart,
  type WeekBarChartProps,
} from './components/WeekBarChart';
export {
  SubjectSplitBar,
  type SubjectSplitBarProps,
} from './components/SubjectSplitBar';
export {
  StreakGrid,
  type StreakGridProps,
} from './components/StreakGrid';
export {
  StatTile,
  type StatTileProps,
} from './components/StatTile';
