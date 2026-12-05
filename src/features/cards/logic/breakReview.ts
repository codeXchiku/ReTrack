/**
 * Pure helpers for break-time quick review card counts and banner state.
 * No React Native or database imports.
 */

export const BREAK_REVIEW_LIMIT = 5;

export type BreakPhase = 'focus' | 'break' | 'longBreak';
export type BreakTimerStatus = 'running' | 'paused' | 'awaitingNext' | 'finished';

export interface BreakBannerFocusSnapshot {
  phase: BreakPhase;
  status: BreakTimerStatus;
}

export type BreakBannerViewState =
  | { kind: 'running'; formattedRemaining: string }
  | { kind: 'over' };

/**
 * Returns the capped quick-review card count: min(5, due + newAvailable).
 */
export function breakCount(due: number, newAvailable: number): number {
  const safeDue = Number.isFinite(due) ? Math.max(0, Math.floor(due)) : 0;
  const safeNew = Number.isFinite(newAvailable)
    ? Math.max(0, Math.floor(newAvailable))
    : 0;
  return Math.min(BREAK_REVIEW_LIMIT, safeDue + safeNew);
}

/**
 * Formats the break panel card headline ("5 cards are due" / "1 card is due").
 */
export function formatBreakCardTitle(count: number): string {
  const safe = Math.max(0, Math.floor(count));
  return safe === 1 ? '1 card is due' : `${safe} cards are due`;
}

/**
 * Formats the primary quick-review CTA button ("Quick review (5 cards)").
 */
export function formatBreakButtonTitle(count: number): string {
  const safe = Math.max(0, Math.floor(count));
  return safe === 1
    ? 'Quick review (1 card)'
    : `Quick review (${safe} cards)`;
}

/**
 * Formats remaining break milliseconds as "M:SS" (e.g. "3:12" or "0:45") or "H:MM:SS".
 */
export function formatBreakCountdown(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) {
    return '0:00';
  }

  const totalSecs = Math.ceil(ms / 1000);
  const hours = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  const ss = String(secs).padStart(2, '0');

  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${ss}`;
  }
  return `${mins}:${ss}`;
}

/**
 * Derives BreakBanner display state from active timer snapshot and remaining milliseconds.
 */
export function getBreakBannerState(input: {
  active: BreakBannerFocusSnapshot | null;
  remainingMs: number | null;
}): BreakBannerViewState {
  const { active, remainingMs } = input;
  if (!active) {
    return { kind: 'over' };
  }

  const isBreakPhase =
    active.phase === 'break' || active.phase === 'longBreak';
  const isActiveStatus =
    active.status === 'running' || active.status === 'paused';
  const hasTimeLeft = remainingMs === null || remainingMs > 0;

  if (isBreakPhase && isActiveStatus && hasTimeLeft) {
    return {
      kind: 'running',
      formattedRemaining: formatBreakCountdown(remainingMs ?? 0),
    };
  }

  return { kind: 'over' };
}
