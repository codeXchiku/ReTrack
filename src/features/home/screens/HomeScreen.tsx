import React, { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { navigateTo } from '@/core/navigation';
import { Slot } from '@/core/registry';
import { spacing, useTheme } from '@/core/theme';
import { Screen, Text } from '@/core/ui';
import { useDueCount } from '@/features/cards';
import { focusController, lastConfigSetting } from '@/features/focus';
import { useStreak, useTodayFocusedSecs } from '@/features/sessions';
import { useDailyGoalMin, useExam } from '@/features/settings';
import { useSubjects } from '@/features/subjects';
import { GoalCard } from '../components/GoalCard';
import { HomeStatTiles } from '../components/HomeStatTiles';
import { StartFocusButton } from '../components/StartFocusButton';
import { SubjectChipsRow } from '../components/SubjectChipsRow';
import { examChipText, greetingFor } from '../logic/homeText';

const HOUR_REFRESH_MS = 60_000;

/**
 * Main Home dashboard tab showing greeting, exam chip, daily goal ring,
 * streak/review tiles, primary start/resume action, subject selector, and dashboard slot.
 */
export function HomeScreen(): React.JSX.Element {
  const { tokens } = useTheme();
  const [hour, setHour] = useState<number>(() => new Date().getHours());

  const exam = useExam();
  const examBadge = examChipText(exam.daysLeft);

  const todaySecs = useTodayFocusedSecs();
  const goalMin = useDailyGoalMin();
  const streak = useStreak();
  const dueCount = useDueCount();
  const subjects = useSubjects();
  const lastConfig = lastConfigSetting.useValue();

  const selectedSubjectId =
    lastConfig?.subjectId && subjects.some(s => s.id === lastConfig.subjectId)
      ? lastConfig.subjectId
      : null;

  useEffect(() => {
    const refreshHour = () => {
      const nextHour = new Date().getHours();
      setHour(prev => (prev === nextHour ? prev : nextHour));
    };

    const interval = setInterval(refreshHour, HOUR_REFRESH_MS);
    const appSub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refreshHour();
      }
    });

    return () => {
      clearInterval(interval);
      appSub.remove();
    };
  }, []);

  return (
    <Screen
      scrollable
      contentContainerStyle={styles.content}
      accessibilityLabel="Home Screen"
    >
      <View style={styles.headerRow}>
        <View style={styles.greetingCol}>
          <Text
            variant="title"
            color="text"
            accessibilityRole="header"
            numberOfLines={1}
          >
            {greetingFor(hour)}
          </Text>
          <Text variant="body" color="textMuted" style={styles.subGreeting}>
            Hey, Aspirant!
          </Text>
        </View>

        {examBadge ? (
          <Pressable
            onPress={() => navigateTo('me', 'settings')}
            accessibilityRole="button"
            accessibilityLabel={`${examBadge}. Open exam settings`}
            style={({ pressed }) => [
              styles.examChip,
              {
                borderColor: tokens.colors.danger,
                backgroundColor: tokens.colors.surface,
                borderRadius: tokens.radii.pill,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text
              variant="caption"
              color="danger"
              style={styles.examChipText}
              numberOfLines={1}
            >
              {examBadge}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <GoalCard todaySecs={todaySecs} goalMin={goalMin} />

      <HomeStatTiles
        currentStreak={streak.current}
        todayQualified={streak.todayQualified}
        dueCount={dueCount}
      />

      <StartFocusButton />

      <SubjectChipsRow
        subjects={subjects}
        selectedSubjectId={selectedSubjectId}
        onSelectSubject={id => focusController.setLastSubject(id)}
      />

      <Slot name="home.dashboard" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xl,
    gap: spacing.md,
  },
  greetingCol: {
    flex: 1,
  },
  subGreeting: {
    marginTop: spacing.xs,
  },
  examChip: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  examChipText: {
    fontWeight: '700',
    letterSpacing: 0.4,
  },
});
