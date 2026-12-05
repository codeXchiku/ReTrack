import { formatStatsDuration, type WeekBar } from './aggregate';

export const BAR_CHART_HEIGHT = 120;
export const MIN_NON_ZERO_BAR_HEIGHT = 8;
export const FUTURE_STUB_HEIGHT = 4;

const FULL_WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

export type BarVisualRole = 'today' | 'future' | 'default';

export interface WeekBarGeometry {
  bar: WeekBar;
  weekday: string;
  height: number;
  maxSecs: number;
  role: BarVisualRole;
}

/**
 * Returns the full weekday name ('Monday'..'Sunday') for a bar index (0..6).
 */
export function getWeekdayName(index: number): string {
  const safeIndex = Math.max(0, Math.min(6, Math.floor(index)));
  return FULL_WEEKDAYS[safeIndex]!;
}

/**
 * Computes pixel height for a single weekly bar.
 * - Future days get a fixed thin stub height (`FUTURE_STUB_HEIGHT`).
 * - Zero/negative seconds get 0 height.
 * - Non-zero days scale proportionally to `maxSecs` with a minimum visible floor.
 */
export function computeBarHeight(
  secs: number,
  maxSecs: number,
  chartHeight: number = BAR_CHART_HEIGHT,
  isFuture: boolean = false,
): number {
  const safeChartHeight = Math.max(0, chartHeight);
  if (safeChartHeight === 0) {
    return 0;
  }

  if (isFuture) {
    return Math.min(safeChartHeight, FUTURE_STUB_HEIGHT);
  }

  const safeSecs = Number.isFinite(secs) ? Math.max(0, secs) : 0;
  if (safeSecs <= 0 || maxSecs <= 0 || !Number.isFinite(maxSecs)) {
    return 0;
  }

  const proportional = Math.round((safeSecs / maxSecs) * safeChartHeight);
  const minFloor = Math.min(safeChartHeight, MIN_NON_ZERO_BAR_HEIGHT);
  return Math.min(safeChartHeight, Math.max(minFloor, proportional));
}

/**
 * Builds geometry specs for all 7 weekly bars.
 */
export function buildWeekBarGeometries(
  bars: readonly WeekBar[],
  chartHeight: number = BAR_CHART_HEIGHT,
): WeekBarGeometry[] {
  const maxSecs = bars.reduce(
    (max, b) => (b.isFuture ? max : Math.max(max, b.secs)),
    0,
  );

  return bars.map((bar, index) => {
    const role: BarVisualRole = bar.isFuture
      ? 'future'
      : bar.isToday
        ? 'today'
        : 'default';

    return {
      bar,
      weekday: getWeekdayName(index),
      height: computeBarHeight(bar.secs, maxSecs, chartHeight, bar.isFuture),
      maxSecs,
      role,
    };
  });
}

/**
 * Formats seconds into an exact human duration string for tooltips
 * (e.g. '0m', '45s', '1m 15s', '25m', '9h 40m').
 */
export function formatExactTooltipDuration(secs: number): string {
  const safeSecs = Number.isFinite(secs) ? Math.max(0, Math.floor(secs)) : 0;
  if (safeSecs === 0) {
    return '0m';
  }
  if (safeSecs < 60) {
    return `${safeSecs}s`;
  }
  if (safeSecs < 3600) {
    const mins = Math.floor(safeSecs / 60);
    const remSecs = safeSecs % 60;
    return remSecs === 0 ? `${mins}m` : `${mins}m ${remSecs}s`;
  }
  return formatStatsDuration(safeSecs);
}

/**
 * Formats tooltip text shown when tapping a bar (weekday + exact duration).
 */
export function formatBarTooltip(bar: WeekBar, index: number): string {
  const weekday = getWeekdayName(index);
  return `${weekday} • ${formatExactTooltipDuration(bar.secs)}`;
}

/**
 * Formats seconds for screen-reader speech, e.g.:
 * '9 hours 40 minutes', '45 minutes', '1 hour', '30 seconds', '0 minutes'.
 */
export function formatSpokenDuration(secs: number): string {
  const safeSecs = Number.isFinite(secs) ? Math.max(0, Math.floor(secs)) : 0;
  if (safeSecs === 0) {
    return '0 minutes';
  }
  if (safeSecs < 60) {
    return `${safeSecs} ${safeSecs === 1 ? 'second' : 'seconds'}`;
  }

  const totalMins = Math.floor(safeSecs / 60);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;

  const parts: string[] = [];
  if (hours > 0) {
    parts.push(`${hours} ${hours === 1 ? 'hour' : 'hours'}`);
  }
  if (mins > 0) {
    parts.push(`${mins} ${mins === 1 ? 'minute' : 'minutes'}`);
  }
  return parts.join(' ');
}

/**
 * Builds the accessible summary label for the entire weekly bar chart.
 */
export function buildWeekChartAccessibilityLabel(
  bars: readonly WeekBar[],
  weekTotalSecs: number,
): string {
  const totalText = formatSpokenDuration(weekTotalSecs);
  const dayDescriptions = bars.map(
    (bar, idx) => `${getWeekdayName(idx)} ${formatSpokenDuration(bar.secs)}`,
  );
  return `This week: ${totalText}. ${dayDescriptions.join(', ')}.`;
}

/**
 * Builds the individual accessibility label for a single bar button.
 */
export function buildBarAccessibilityLabel(bar: WeekBar, index: number): string {
  const weekday = getWeekdayName(index);
  const suffix = bar.isToday ? ' (today)' : bar.isFuture ? ' (upcoming)' : '';
  return `${weekday}${suffix}: ${formatSpokenDuration(bar.secs)}`;
}

/**
 * Formats a split fraction [0..1] as a whole-number percentage string ('25%').
 */
export function formatSplitPercent(fraction: number): string {
  const safe = Number.isFinite(fraction)
    ? Math.max(0, Math.min(1, fraction))
    : 0;
  return `${Math.round(safe * 100)}%`;
}
