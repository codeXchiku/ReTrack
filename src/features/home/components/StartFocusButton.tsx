import React, { useContext, useEffect, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import { navigateTo } from '@/core/navigation';
import { silenceDefaultSetting } from '@/core/prefs';
import { spacing, useTheme } from '@/core/theme';
import { showToast, Text } from '@/core/ui';
import { useNow } from '@/core/time';
import {
  buildConfig,
  focusController,
  formatClock,
  getElapsedMs,
  getRemainingMs,
  lastConfigSetting,
  type StartFocusError,
  useFocusActive,
} from '@/features/focus';
import { useSubject } from '@/features/subjects';
import { startButtonLabels } from '../logic/homeText';

function useOptionalIsFocused(): boolean {
  const navigation = useContext(NavigationContext);
  const [focused, setFocused] = useState<boolean>(() =>
    navigation ? navigation.isFocused() : true,
  );

  useEffect(() => {
    if (!navigation) {
      return;
    }
    setFocused(navigation.isFocused());
    const unsubFocus = navigation.addListener('focus', () => setFocused(true));
    const unsubBlur = navigation.addListener('blur', () => setFocused(false));
    return () => {
      unsubFocus();
      unsubBlur();
    };
  }, [navigation]);

  return focused;
}

function formatStartFailureMessage(error: StartFocusError): string {
  if (error === 'already_active') {
    return 'A focus session is already active';
  }
  return 'Could not start focus session';
}

/**
 * Primary Home focus CTA. Re-renders once per second ONLY internally when a session is running.
 */
export function StartFocusButton(): React.JSX.Element {
  const { tokens } = useTheme();
  const active = useFocusActive();
  const isFocused = useOptionalIsFocused();
  const isRunning = active?.status === 'running' && isFocused;
  const now = useNow({ enabled: isRunning, intervalMs: 1000 });
  const lastConfig = lastConfigSetting.useValue();

  const subjectId = active
    ? active.config.subjectId
    : (lastConfig?.subjectId ?? null);
  const subject = useSubject(subjectId);
  const subjectName = subject?.name ?? null;

  if (active) {
    const remainingMs = getRemainingMs(active, now);
    const elapsedMs = getElapsedMs(active, now);
    const clockStr =
      remainingMs !== null
        ? formatClock(remainingMs, active.config.mode)
        : formatClock(elapsedMs, 'stopwatch');
    const title = `RESUME SESSION - ${clockStr}`;
    const modeName = active.config.mode === 'pomodoro' ? 'Pomodoro' : 'Simple';
    const subtitle = `${subjectName ?? 'No subject'} | ${modeName}`;

    return (
      <Pressable
        onPress={() => navigateTo('focus')}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${subtitle}`}
        style={({ pressed }) => [
          styles.button,
          {
            backgroundColor: tokens.colors.primary,
            borderRadius: tokens.radii.md,
            opacity: pressed ? 0.9 : 1,
          },
        ]}
      >
        <Text
          variant="heading"
          color="onPrimary"
          style={styles.title}
          numberOfLines={1}
        >
          {title}
        </Text>
        <Text
          variant="caption"
          color="onPrimary"
          style={styles.subtitle}
          numberOfLines={1}
        >
          {subtitle}
        </Text>
      </Pressable>
    );
  }

  const labels = startButtonLabels(lastConfig, subjectName);

  const handleStart = () => {
    let res = focusController.startLast();
    if (!res.ok && res.error === 'no_last_config') {
      res = focusController.start(
        buildConfig({
          mode: 'pomodoro',
          subjectId: null,
          silence: silenceDefaultSetting.get(),
          keepAwake: true,
        }),
      );
    }

    if (!res.ok) {
      showToast(formatStartFailureMessage(res.error), 'error');
      return;
    }

    navigateTo('focus', labels.subTab);
  };

  return (
    <Pressable
      onPress={handleStart}
      accessibilityRole="button"
      accessibilityLabel={`${labels.title}, ${labels.subtitle}`}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: tokens.colors.primary,
          borderRadius: tokens.radii.md,
          opacity: pressed ? 0.9 : 1,
        },
      ]}
    >
      <Text
        variant="heading"
        color="onPrimary"
        style={styles.title}
        numberOfLines={1}
      >
        {labels.title}
      </Text>
      <Text
        variant="caption"
        color="onPrimary"
        style={styles.subtitle}
        numberOfLines={1}
      >
        {labels.subtitle}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 68,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xl,
  },
  title: {
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  subtitle: {
    marginTop: spacing.xs,
    opacity: 0.85,
  },
});
