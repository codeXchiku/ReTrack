import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { spacing, useTheme } from '@/core/theme';
import { useToday } from '@/core/time';
import { Text } from '@/core/ui';
import { openTodoDay, openTodoHistory } from '../api/navigation';
import { usePendingPastDays } from '../hooks/useTodosHooks';
import type { PastDaySummary } from '../logic/types';
import { confirmAndDeleteDay } from '../services/todoFeedback';
import { PastDayCard } from './PastDayCard';

/**
 * Home dashboard slot widget showing up to 3 pending past days (unfinished to-dos),
 * hidden completely when there are no pending past days.
 */
export function EarlierTodosSection(): React.JSX.Element | null {
  const { tokens } = useTheme();
  const todayStr = useToday();
  const { days, hasAnyHistory, historyCount } = usePendingPastDays(3);
  const [busyDay, setBusyDay] = useState<string | null>(null);
  const deleteLockRef = useRef(false);

  if (days.length === 0) {
    return null;
  }

  const handleDeleteDay = async (summary: PastDaySummary, label: string) => {
    if (deleteLockRef.current) {
      return;
    }
    deleteLockRef.current = true;
    setBusyDay(summary.day);
    try {
      await confirmAndDeleteDay(summary, label);
    } finally {
      deleteLockRef.current = false;
      setBusyDay(null);
    }
  };

  return (
    <View style={styles.section} accessibilityLabel="Earlier to-dos section">
      <Text
        variant="caption"
        color="textMuted"
        accessibilityRole="header"
        style={[styles.caption, { color: tokens.colors.textMuted }]}
      >
        Earlier to-dos
      </Text>

      {days.map(summary => (
        <PastDayCard
          key={summary.day}
          summary={summary}
          today={todayStr}
          disabled={busyDay === summary.day}
          onPress={openTodoDay}
          onDeleteDay={(item, label) => {
            handleDeleteDay(item, label).catch(() => {});
          }}
        />
      ))}

      {(historyCount > 3 || hasAnyHistory) && (
        <Pressable
          onPress={() => openTodoHistory()}
          accessibilityRole="button"
          accessibilityLabel={`See all ${historyCount} days`}
          style={({ pressed }) => [
            styles.seeAllButton,
            { opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Text variant="caption" color="primary" style={styles.seeAllText}>
            See all days ({historyCount})
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: spacing.xl,
  },
  caption: {
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: spacing.sm,
  },
  seeAllButton: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  seeAllText: {
    fontWeight: '600',
  },
});
