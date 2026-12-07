import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useKeepAwake } from '@sayem314/react-native-keep-awake';
import { Slot } from '@/core/registry';
import { spacing, useTheme } from '@/core/theme';
import {
  Button,
  Screen,
  Text,
  confirm,
} from '@/core/ui';
import { SubjectChip, getSubjectSync } from '@/features/subjects';
import {
  awaitingNextTitle,
  phaseTitle,
} from '../logic/labels';
import { getFocusedMs } from '../logic/selectors';
import { getStopDialogMessage } from '../logic/timerFormat';
import type { TimerState } from '../logic/types';
import { focusController } from '../services/focusController';
import { CountdownRingClock, StopwatchClock } from './ActiveSessionClock';
import { RoundDots } from './RoundDots';

function ScreenKeepAwake(): null {
  useKeepAwake();
  return null;
}

function PulsingDot({ isRunning }: { isRunning: boolean }): React.JSX.Element {
  const { tokens } = useTheme();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (isRunning) {
      opacity.value = withRepeat(
        withTiming(0.3, { duration: 600, reduceMotion: ReduceMotion.System }),
        -1,
        true,
      );
    } else {
      opacity.value = 1;
    }
  }, [isRunning, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <View style={styles.pulsingDotContainer}>
      <Animated.View
        style={[
          styles.pulsingDot,
          { backgroundColor: tokens.colors.primary },
          animatedStyle,
        ]}
      />
      <Text variant="caption" color="textMuted">
        {isRunning ? 'RECORDING' : 'PAUSED'}
      </Text>
    </View>
  );
}

export type ActiveSessionViewProps = {
  state: TimerState;
};

/**
 * Active timer session screen component.
 * Static layout, badges, slots, and controls never re-render on 1s timer ticks;
 * only the isolated clock readout re-renders once per second.
 */
export function ActiveSessionView({
  state,
}: ActiveSessionViewProps): React.JSX.Element {
  const { tokens, isDark } = useTheme();
  const [isBusy, setIsBusy] = useState(false);
  const actionLockRef = useRef(false);

  const isRunning = state.status === 'running';
  const isAwaitingNext = state.status === 'awaitingNext';
  const isPomodoro = state.config.mode === 'pomodoro';
  const isStopwatch = state.config.mode === 'stopwatch';
  const isFocusPhase = state.phase === 'focus';
  const isBreakPhase = state.phase === 'break' || state.phase === 'longBreak';

  // Read-only subject
  const subject = state.config.subjectId
    ? getSubjectSync(state.config.subjectId)
    : null;

  // Phase branding
  const phaseLabelText = phaseTitle(state);
  const phaseColor =
    isPomodoro && isFocusPhase
      ? tokens.colors.focus
      : isFocusPhase
      ? isDark
        ? tokens.colors.primary
        : tokens.colors.text
      : tokens.colors.success;

  // 250ms crossfade animation on phase/status change
  const fadeAnim = useSharedValue(1);
  useEffect(() => {
    fadeAnim.value = 0;
    fadeAnim.value = withTiming(1, {
      duration: 250,
      easing: Easing.out(Easing.ease),
      reduceMotion: ReduceMotion.System,
    });
  }, [state.phase, state.status, fadeAnim]);

  const fadeAnimatedStyle = useAnimatedStyle(() => ({
    opacity: fadeAnim.value,
  }));

  const runLocked = async (fn: () => Promise<void>) => {
    if (actionLockRef.current) {
      return;
    }
    actionLockRef.current = true;
    setIsBusy(true);
    try {
      await fn();
    } finally {
      actionLockRef.current = false;
      setIsBusy(false);
    }
  };

  const handlePause = () =>
    runLocked(async () => {
      await focusController.pause();
    });

  const handleResume = () =>
    runLocked(async () => {
      if (state.status === 'awaitingNext') {
        await focusController.startNext();
      } else {
        await focusController.resume();
      }
    });

  const handleSkipBreak = () =>
    runLocked(async () => {
      await focusController.skipBreak();
    });

  const handleStop = () =>
    runLocked(async () => {
      const currentNow = focusController.getClock().now();
      const focusedMs = getFocusedMs(state, currentNow);
      const focusedSecs = Math.floor(focusedMs / 1000);
      const message = getStopDialogMessage(focusedSecs);

      const confirmed = await confirm({
        title: 'End session',
        message,
        confirmLabel: 'End Session',
        cancelLabel: 'Keep Going',
        destructive: true,
      });

      if (confirmed) {
        await focusController.stop();
      }
    });

  return (
    <Screen
      scrollable
      style={styles.container}
      accessibilityLabel="Active Focus Session Screen"
    >
      {isRunning && state.config.keepAwake && <ScreenKeepAwake />}

      <View style={styles.content}>
        {/* Header: Subject & Phase */}
        <View style={styles.header}>
          {subject && (
            <View style={styles.chipWrapper}>
              <SubjectChip name={subject.name} color={subject.color} />
            </View>
          )}

          {!isAwaitingNext && (
            <Text
              variant="caption"
              color="primary"
              style={[styles.phaseLabel, { color: phaseColor }]}
            >
              {phaseLabelText}
            </Text>
          )}

          <View style={styles.activeBadgesWrapper}>
            <Slot name="focus.activeBadges" />
          </View>
        </View>

        {/* Center Display with 250ms crossfade on phase change */}
        <Animated.View style={[styles.displayArea, fadeAnimatedStyle]}>
          {isAwaitingNext ? (
            /* Calm awaitingNext view: no countdown */
            <View style={styles.awaitingNextBox}>
              <Text variant="title" color="text" style={styles.awaitingTitle}>
                {awaitingNextTitle(state.round + 1)}
              </Text>
              <Text variant="body" color="textMuted" style={styles.awaitingSub}>
                Take a breath before resuming.
              </Text>

              {isPomodoro && (
                <View style={styles.dotsWrapper}>
                  <RoundDots
                    totalRounds={state.config.rounds}
                    currentRound={state.round}
                    phase={state.phase}
                    status="awaitingNext"
                    color={tokens.colors.focus}
                  />
                </View>
              )}
            </View>
          ) : isStopwatch ? (
            /* Stopwatch Display */
            <View style={styles.stopwatchContainer}>
              <StopwatchClock state={state} />
              <PulsingDot isRunning={isRunning} />
            </View>
          ) : (
            /* Countdown / Pomodoro Progress Ring */
            <View style={styles.ringWrapper}>
              <CountdownRingClock state={state} phaseColor={phaseColor} />

              {/* Round dots for Pomodoro */}
              {isPomodoro && (
                <View style={styles.dotsWrapper}>
                  <RoundDots
                    totalRounds={state.config.rounds}
                    currentRound={state.round}
                    phase={state.phase}
                    status={state.status}
                    color={phaseColor}
                  />
                </View>
              )}

              {/* Break friendly message and pluggable panel */}
              {isBreakPhase && (
                <View style={styles.breakSection}>
                  <Text
                    variant="body"
                    color="textMuted"
                    style={styles.breakFriendlyText}
                  >
                    Stretch, drink water, rest your eyes
                  </Text>
                  <View style={styles.breakPanelSlot}>
                    <Slot name="focus.breakPanel" />
                  </View>
                </View>
              )}
            </View>
          )}
        </Animated.View>

        {/* Action Controls */}
        <View style={styles.controls}>
          {isAwaitingNext ? (
            /* awaitingNext: Primary Start round N + Secondary End session */
            <>
              <Button
                title={`Start round ${state.round + 1}`}
                variant="primary"
                size="lg"
                disabled={isBusy}
                onPress={handleResume}
                accessibilityLabel={`Start round ${state.round + 1}`}
              />
              <View style={styles.buttonSpacer} />
              <Button
                title="End session"
                variant="secondary"
                size="md"
                disabled={isBusy}
                onPress={handleStop}
                accessibilityLabel="End session"
              />
            </>
          ) : (
            /* Running / Paused controls */
            <>
              {isRunning ? (
                <Button
                  title="Pause"
                  variant="primary"
                  size="lg"
                  disabled={isBusy}
                  onPress={handlePause}
                  accessibilityLabel="Pause focus timer"
                />
              ) : (
                <Button
                  title="Resume"
                  variant="primary"
                  size="lg"
                  disabled={isBusy}
                  onPress={handleResume}
                  accessibilityLabel="Resume focus timer"
                />
              )}

              {/* Skip break button during break or long break */}
              {isBreakPhase && (
                <>
                  <View style={styles.buttonSpacer} />
                  <Button
                    title="Skip break"
                    variant="secondary"
                    size="md"
                    disabled={isBusy}
                    onPress={handleSkipBreak}
                    accessibilityLabel="Skip break and start next phase"
                  />
                </>
              )}

              <View style={styles.buttonSpacer} />

              <Button
                title="Stop"
                variant="secondary"
                size="md"
                disabled={isBusy}
                onPress={handleStop}
                accessibilityLabel="Stop focus timer"
              />
            </>
          )}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    padding: spacing.lg,
    justifyContent: 'space-between',
  },
  header: {
    alignItems: 'center',
    paddingTop: spacing.md,
    minHeight: 60,
  },
  chipWrapper: {
    marginBottom: spacing.xs,
  },
  phaseLabel: {
    letterSpacing: 2,
    fontWeight: '700',
  },
  activeBadgesWrapper: {
    marginTop: spacing.xs,
    alignItems: 'center',
  },
  displayArea: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: spacing.xl,
  },
  ringWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsWrapper: {
    marginTop: spacing.md,
  },
  breakSection: {
    alignItems: 'center',
    marginTop: spacing.md,
    width: '100%',
  },
  breakFriendlyText: {
    textAlign: 'center',
    fontStyle: 'italic',
  },
  breakPanelSlot: {
    width: '100%',
  },
  awaitingNextBox: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.md,
  },
  awaitingTitle: {
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  awaitingSub: {
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  stopwatchContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  pulsingDotContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    gap: spacing.xs,
  },
  pulsingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  controls: {
    paddingBottom: spacing.lg,
    width: '100%',
  },
  buttonSpacer: {
    height: spacing.md,
  },
});
