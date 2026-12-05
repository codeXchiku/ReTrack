import { addDays } from '@/core/time';
import { STREAK_MIN_SECS } from '@/features/sessions';

export type WeekDayLabel = 'M' | 'T' | 'W' | 'T' | 'F' | 'S' | 'S';

const WEEK_LABELS: readonly WeekDayLabel[] = [
  'M',
  'T',
  'W',
  'T',
  'F',
  'S',
  'S',
];

const DEFAULT_MUTED_COLOR = '#8C90B5';

export interface WeekBar {
  day: string;
  label: WeekDayLabel;
  secs: number;
  isToday: boolean;
  isFuture: boolean;
}

export interface SubjectSplitInputRow {
  subjectId: string | null;
  secs: number;
}

export interface SubjectMeta {
  name: string;
  color: string;
}

export interface SubjectSplitSegment {
  subjectId: string | null;
  name: string;
  color: string;
  secs: number;
  fraction: number;
}

export interface StreakGridCell {
  day: string;
  secs: number;
  qualified: boolean;
  isToday: boolean;
  isFuture: boolean;
}

/**
 * Returns the Monday ('YYYY-MM-DD') of the ISO week containing `day`.
 */
export function getWeekStartDay(day: string): string {
  const [yearStr, monthStr, dateStr] = day.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr) - 1;
  const date = Number(dateStr);
  const utcDay = new Date(Date.UTC(year, month, date)).getUTCDay();
  const mondayOffset = (utcDay + 6) % 7;
  return addDays(day, -mondayOffset);
}

/**
 * Builds the 7 bars (Monday..Sunday) for the current ISO week of `today`.
 */
export function weekBars(
  totalsByDay: Record<string, number>,
  today: string,
): WeekBar[] {
  const monday = getWeekStartDay(today);

  return WEEK_LABELS.map((label, index) => {
    const day = addDays(monday, index);
    const rawSecs = totalsByDay[day] ?? 0;
    return {
      day,
      label,
      secs: Number.isFinite(rawSecs) ? Math.max(0, rawSecs) : 0,
      isToday: day === today,
      isFuture: day > today,
    };
  });
}

/**
 * Sums total focused seconds across a week's bars.
 */
export function weekTotalSecs(bars: readonly WeekBar[]): number {
  return bars.reduce((sum, bar) => sum + bar.secs, 0);
}

/**
 * Groups subject totals into descending segments, capping at `maxSegments` by
 * merging any overflow beyond `maxSegments - 1` into an "Other" segment.
 */
export function subjectSplit(
  rows: readonly SubjectSplitInputRow[],
  subjectsById: Record<string, SubjectMeta | undefined>,
  maxSegments: number = 4,
  mutedColor: string = DEFAULT_MUTED_COLOR,
): SubjectSplitSegment[] {
  if (rows.length === 0) {
    return [];
  }

  const aggregated = new Map<string | null, number>();
  for (const row of rows) {
    const safeSecs = Number.isFinite(row.secs) ? Math.max(0, row.secs) : 0;
    if (safeSecs <= 0) {
      continue;
    }
    const key = row.subjectId ?? null;
    aggregated.set(key, (aggregated.get(key) ?? 0) + safeSecs);
  }

  if (aggregated.size === 0) {
    return [];
  }

  const resolved: Omit<SubjectSplitSegment, 'fraction'>[] = [];
  for (const [subjectId, secs] of aggregated.entries()) {
    if (subjectId === null) {
      resolved.push({
        subjectId: null,
        name: 'No subject',
        color: mutedColor,
        secs,
      });
    } else {
      const meta = subjectsById[subjectId];
      resolved.push({
        subjectId,
        name: meta?.name ?? 'No subject',
        color: meta?.color ?? mutedColor,
        secs,
      });
    }
  }

  // Sort strictly descending by seconds, with deterministic tie-breakers
  resolved.sort((a, b) => {
    if (b.secs !== a.secs) {
      return b.secs - a.secs;
    }
    const nameOrder = a.name.localeCompare(b.name);
    if (nameOrder !== 0) {
      return nameOrder;
    }
    return (a.subjectId ?? '').localeCompare(b.subjectId ?? '');
  });

  const cap = Math.max(1, Math.floor(maxSegments));
  let segments: Omit<SubjectSplitSegment, 'fraction'>[];

  if (resolved.length > cap) {
    const keepCount = Math.max(0, cap - 1);
    const head = resolved.slice(0, keepCount);
    const tail = resolved.slice(keepCount);
    const otherSecs = tail.reduce((sum, item) => sum + item.secs, 0);

    segments = [
      ...head,
      {
        subjectId: null,
        name: 'Other',
        color: mutedColor,
        secs: otherSecs,
      },
    ];
  } else {
    segments = resolved;
  }

  const totalSecs = segments.reduce((sum, item) => sum + item.secs, 0);
  if (totalSecs <= 0) {
    return [];
  }

  let prefixSum = 0;
  return segments.map((segment, index) => {
    const isLast = index === segments.length - 1;
    const fraction = isLast
      ? Math.max(0, 1 - prefixSum)
      : segment.secs / totalSecs;
    prefixSum += fraction;
    return {
      ...segment,
      fraction,
    };
  });
}

/**
 * Builds a grid of `weeks` rows (oldest week first, current week last),
 * each with 7 Monday..Sunday cells.
 */
export function streakGrid(
  totalsByDay: Record<string, number>,
  today: string,
  weeks: number = 4,
  minSecs: number = STREAK_MIN_SECS,
): StreakGridCell[][] {
  const safeWeeks = Math.max(1, Math.floor(weeks));
  const currentMonday = getWeekStartDay(today);
  const firstMonday = addDays(currentMonday, -(safeWeeks - 1) * 7);

  const rows: StreakGridCell[][] = [];
  for (let weekIndex = 0; weekIndex < safeWeeks; weekIndex += 1) {
    const rowMonday = addDays(firstMonday, weekIndex * 7);
    const row: StreakGridCell[] = [];

    for (let dayIndex = 0; dayIndex < 7; dayIndex += 1) {
      const day = addDays(rowMonday, dayIndex);
      const rawSecs = totalsByDay[day] ?? 0;
      const secs = Number.isFinite(rawSecs) ? Math.max(0, rawSecs) : 0;
      const isFuture = day > today;

      row.push({
        day,
        secs,
        qualified: !isFuture && secs >= minSecs,
        isToday: day === today,
        isFuture,
      });
    }

    rows.push(row);
  }

  return rows;
}

/**
 * Formats seconds for stats display as `'9h 40m'`, `'45m'`, `'1h'`, or `'0m'`.
 */
export function formatStatsDuration(secs: number): string {
  const safeSecs = Number.isFinite(secs) ? Math.max(0, Math.floor(secs)) : 0;
  const totalMins = Math.floor(safeSecs / 60);
  if (totalMins < 60) {
    return `${totalMins}m`;
  }

  const hours = Math.floor(totalMins / 60);
  const remainingMins = totalMins % 60;
  if (remainingMins === 0) {
    return `${hours}h`;
  }
  return `${hours}h ${remainingMins}m`;
}
