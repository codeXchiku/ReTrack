import type { TimerConfig } from '@/features/focus';

const DEFAULT_POMODORO_FOCUS_MS = 25 * 60 * 1000;
const DEFAULT_COUNTDOWN_FOCUS_MS = 30 * 60 * 1000;

export interface GoalProgressResult {
  progress: number;
  percent: number;
  reached: boolean;
  todayText: string;
  targetText: string;
}

export interface StartButtonLabelsResult {
  title: string;
  subtitle: string;
  subTab: 'pomodoro' | 'simple';
}

export interface StreakTileTextResult {
  title: string;
  caption: string | null;
}

/**
 * Returns a time-of-day greeting for a local 24h hour (0..23).
 */
export function greetingFor(hour: number): string {
  const safeHour = Number.isFinite(hour)
    ? ((Math.floor(hour) % 24) + 24) % 24
    : 12;

  if (safeHour < 12) {
    return 'Good morning';
  }
  if (safeHour < 17) {
    return 'Good afternoon';
  }
  return 'Good evening';
}

/**
 * Formats the exam countdown badge text, or null when no upcoming exam is set.
 */
export function examChipText(daysLeft: number | null): string | null {
  if (daysLeft === null || !Number.isFinite(daysLeft) || daysLeft < 0) {
    return null;
  }

  const safeDays = Math.floor(daysLeft);
  if (safeDays === 0) {
    return 'TODAY!';
  }
  if (safeDays === 1) {
    return 'EXAM IN 1 DAY';
  }
  return `EXAM IN ${safeDays} DAYS`;
}

/**
 * Formats a duration in seconds as `'0m'`, `'45m'`, `'1h'`, or `'1h 18m'`.
 */
export function formatGoalDuration(secs: number): string {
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

/**
 * Computes ring progress, integer percentage, completion state, and display copy for the daily goal card.
 */
export function goalProgress(
  todaySecs: number,
  goalMin: number,
): GoalProgressResult {
  const safeTodaySecs = Number.isFinite(todaySecs)
    ? Math.max(0, Math.floor(todaySecs))
    : 0;
  const safeGoalMin =
    Number.isFinite(goalMin) && goalMin > 0 ? Math.floor(goalMin) : 1;
  const goalSecs = safeGoalMin * 60;

  const rawRatio = safeTodaySecs / goalSecs;
  const progress = Math.min(1, Math.max(0, rawRatio));
  const reached = safeTodaySecs >= goalSecs;
  const percent = reached ? 100 : Math.min(99, Math.round(progress * 100));

  return {
    progress,
    percent,
    reached,
    todayText: formatGoalDuration(safeTodaySecs),
    targetText: `of ${formatGoalDuration(goalSecs)} target`,
  };
}

function formatTimerClockMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) {
    return '00:00';
  }
  const totalSecs = Math.ceil(ms / 1000);
  const hours = Math.floor(totalSecs / 3600);
  const minutes = Math.floor((totalSecs % 3600) / 60);
  const seconds = totalSecs % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * Formats the primary Home Start button labels and destination Focus sub-tab.
 * Defaults to Pomodoro 25:00 with "No subject" when no prior config exists.
 */
export function startButtonLabels(
  config: TimerConfig | null,
  subjectName: string | null,
): StartButtonLabelsResult {
  const trimmedSubject = subjectName?.trim();
  const resolvedSubject = trimmedSubject ? trimmedSubject : 'No subject';

  if (!config || config.mode === 'pomodoro') {
    const focusMs =
      config && Number.isFinite(config.focusMs) && config.focusMs > 0
        ? config.focusMs
        : DEFAULT_POMODORO_FOCUS_MS;
    return {
      title: `START FOCUS ${formatTimerClockMs(focusMs)}`,
      subtitle: `${resolvedSubject} | Pomodoro`,
      subTab: 'pomodoro',
    };
  }

  if (config.mode === 'countdown') {
    const focusMs =
      Number.isFinite(config.focusMs) && config.focusMs > 0
        ? config.focusMs
        : DEFAULT_COUNTDOWN_FOCUS_MS;
    return {
      title: `START FOCUS ${formatTimerClockMs(focusMs)}`,
      subtitle: `${resolvedSubject} | Simple`,
      subTab: 'simple',
    };
  }

  return {
    title: 'START FOCUS',
    subtitle: `${resolvedSubject} | Simple`,
    subTab: 'simple',
  };
}

/**
 * Formats the Streak tile title and optional reminder caption when today has not yet qualified.
 */
export function streakTileText(streak: {
  current: number;
  todayQualified: boolean;
}): StreakTileTextResult {
  const safeCurrent = Number.isFinite(streak.current)
    ? Math.max(0, Math.floor(streak.current))
    : 0;
  return {
    title: `${safeCurrent} day streak`,
    caption:
      !streak.todayQualified && safeCurrent > 0
        ? 'Study 10 min to keep it'
        : null,
  };
}

/**
 * Formats the Cards due tile primary label.
 */
export function cardsDueTileText(dueCount: number): string {
  const safeDue = Number.isFinite(dueCount)
    ? Math.max(0, Math.floor(dueCount))
    : 0;
  if (safeDue === 0) {
    return 'All clear';
  }
  if (safeDue === 1) {
    return '1 card due';
  }
  return `${safeDue} cards due`;
}
