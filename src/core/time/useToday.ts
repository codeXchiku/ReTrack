import { useEffect, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import type { Clock } from './clock';
import { systemClock } from './clock';
import { endOfDay, today } from './dates';

/**
 * Computes milliseconds from `nowMs` until shortly after local midnight (at least 1s).
 */
export function msUntilNextMidnight(nowMs: number): number {
  const remaining = endOfDay(nowMs) - nowMs + 50;
  return Math.max(1000, remaining);
}

/**
 * React hook returning the current local calendar day ('YYYY-MM-DD').
 * Automatically refreshes at local midnight and whenever the app returns to foreground.
 * Accepts an optional injected Clock for deterministic rollover testing.
 */
export function useToday(clock: Clock = systemClock): string {
  const [currentDay, setCurrentDay] = useState<string>(() => today(clock));

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let isDisposed = false;

    const syncAndSchedule = () => {
      if (isDisposed) {
        return;
      }
      const nowMs = clock.now();
      const nextDay = today(nowMs);
      setCurrentDay(prev => (prev === nextDay ? prev : nextDay));

      if (timeoutId) {
        clearTimeout(timeoutId);
      }
      timeoutId = setTimeout(syncAndSchedule, msUntilNextMidnight(nowMs));
    };

    const handleAppStateChange = (state: AppStateStatus) => {
      if (state === 'active') {
        syncAndSchedule();
      }
    };

    const sub = AppState.addEventListener('change', handleAppStateChange);
    syncAndSchedule();

    return () => {
      isDisposed = true;
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
      sub.remove();
    };
  }, [clock]);

  return currentDay;
}
