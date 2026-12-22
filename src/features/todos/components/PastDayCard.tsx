import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { spacing, useTheme } from '@/core/theme';
import { Card, ProgressBar, Text } from '@/core/ui';
import { dayLabel } from '../logic/todoRules';
import { formatCounts } from '../logic/todoTree';
import type { PastDaySummary } from '../logic/types';
import { TrashIcon } from './TrashIcon';

export interface PastDayCardProps {
  summary: PastDaySummary;
  today: string;
  muteWhenAllDone?: boolean;
  disabled?: boolean;
  onPress: (day: string) => void;
  onDeleteDay: (summary: PastDaySummary, label: string) => void;
}

/**
 * Pressable summary card for an earlier day's to-dos with progress bar and delete-day button.
 */
export const PastDayCard = memo(function PastDayCardComponent({
  summary,
  today,
  muteWhenAllDone = false,
  disabled = false,
  onPress,
  onDeleteDay,
}: PastDayCardProps): React.JSX.Element {
  const { tokens } = useTheme();
  const label = dayLabel(summary.day, today);
  const allDone = summary.left === 0 && summary.total > 0;
  const muted = muteWhenAllDone && allDone;
  const countsText =
    allDone && muteWhenAllDone
      ? 'All done'
      : formatCounts(summary.done, summary.left);
  const progress = summary.total > 0 ? summary.done / summary.total : 0;

  return (
    <Card style={[styles.card, muted ? styles.mutedCard : undefined]}>
      <View style={styles.row}>
        <Pressable
          onPress={() => onPress(summary.day)}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${countsText || 'no to-dos'}. Open day`}
          style={({ pressed }) => [
            styles.contentPressable,
            { opacity: pressed ? 0.75 : 1 },
          ]}
        >
          <View style={styles.textRow}>
            <Text
              variant="body"
              color={muted ? 'textMuted' : 'text'}
              style={styles.dayText}
            >
              {label}
            </Text>
            <Text variant="caption" color="textMuted">
              {countsText}
            </Text>
          </View>
          <ProgressBar
            progress={progress}
            color={allDone ? tokens.colors.success : tokens.colors.primary}
            height={4}
            style={styles.progressBar}
            accessibilityLabel={`${label} completion progress`}
          />
        </Pressable>

        <Pressable
          onPress={() => onDeleteDay(summary, label)}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={`Delete all to-dos from ${label}`}
          style={styles.deleteButton}
        >
          <TrashIcon color={tokens.colors.textMuted} size={18} />
        </Pressable>
      </View>
    </Card>
  );
});

const styles = StyleSheet.create({
  card: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  mutedCard: {
    opacity: 0.72,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  contentPressable: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
  },
  textRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  dayText: {
    fontWeight: '600',
  },
  progressBar: {
    marginTop: 2,
  },
  deleteButton: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
