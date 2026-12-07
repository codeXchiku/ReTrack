import React from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing } from '@/core/theme';
import { ProgressRing, Text } from '@/core/ui';
import { useFocusNow } from '../hooks';
import { roundLabel } from '../logic/labels';
import {
  getElapsedMs,
  getProgress,
  getRemainingMs,
} from '../logic/selectors';
import { formatClock } from '../logic/timerFormat';
import type { TimerState } from '../logic/types';

function formatTimerA11yLabel(
  remainingMs: number | null,
  elapsedMs: number,
): string {
  if (remainingMs !== null) {
    const remainingMinutes = Math.max(0, Math.ceil(remainingMs / 60000));
    return remainingMinutes === 1
      ? '1 minute remaining'
      : `${remainingMinutes} minutes remaining`;
  }
  const elapsedMinutes = Math.max(0, Math.floor(elapsedMs / 60000));
  return elapsedMinutes === 1
    ? '1 minute elapsed'
    : `${elapsedMinutes} minutes elapsed`;
}

export interface StopwatchClockProps {
  state: TimerState;
}

/**
 * Isolated stopwatch clock readout subscribing to 1s ticks without re-rendering parent controls.
 */
export const StopwatchClock = React.memo(function StopwatchClockBase({
  state,
}: StopwatchClockProps): React.JSX.Element {
  const now = useFocusNow();
  const elapsedMs = getElapsedMs(state, now);
  const timerA11yLabel = formatTimerA11yLabel(null, elapsedMs);

  return (
    <View accessible accessibilityLabel={timerA11yLabel}>
      <Text
        variant="timer"
        color="text"
        maxFontSizeMultiplier={1.2}
        importantForAccessibility="no"
        style={styles.timerText}
      >
        {formatClock(elapsedMs, 'stopwatch')}
      </Text>
    </View>
  );
});

export interface CountdownRingClockProps {
  state: TimerState;
  phaseColor: string;
}

/**
 * Isolated countdown/pomodoro ring and clock readout subscribing to 1s ticks.
 * Uses direct stroke progress updates (duration=0) to avoid continuous 60fps SVG churn.
 */
export const CountdownRingClock = React.memo(function CountdownRingClockBase({
  state,
  phaseColor,
}: CountdownRingClockProps): React.JSX.Element {
  const now = useFocusNow();
  const remainingMs = getRemainingMs(state, now);
  const elapsedMs = getElapsedMs(state, now);
  const progress = getProgress(state, now) ?? 0;
  const timerA11yLabel = formatTimerA11yLabel(remainingMs, elapsedMs);
  const isPomodoro = state.config.mode === 'pomodoro';

  return (
    <ProgressRing
      progress={progress}
      size={260}
      strokeWidth={14}
      color={phaseColor}
      duration={0}
      accessibilityLabel={timerA11yLabel}
      style={styles.ring}
    >
      <View style={styles.ringInner}>
        <Text
          variant="timer"
          color="text"
          maxFontSizeMultiplier={1.2}
          importantForAccessibility="no"
          style={styles.timerText}
        >
          {formatClock(remainingMs ?? 0, state.config.mode)}
        </Text>
        {isPomodoro && (
          <Text variant="caption" color="textMuted" style={styles.roundText}>
            {roundLabel(state)}
          </Text>
        )}
      </View>
    </ProgressRing>
  );
});

const styles = StyleSheet.create({
  ring: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringInner: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerText: {
    textAlign: 'center',
  },
  roundText: {
    marginTop: spacing.xs,
    letterSpacing: 1,
  },
});
