import React from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing, useTheme } from '@/core/theme';
import { Card, ProgressRing, Text } from '@/core/ui';
import { CheckIcon } from '@/core/ui/icons';
import { goalProgress } from '../logic/homeText';

export interface GoalCardProps {
  todaySecs: number;
  goalMin: number;
}

/**
 * Displays today's focus progress against the daily target inside a circular ring card.
 */
export function GoalCard({
  todaySecs,
  goalMin,
}: GoalCardProps): React.JSX.Element {
  const { tokens } = useTheme();
  const info = goalProgress(todaySecs, goalMin);
  const ringColor = info.reached
    ? tokens.colors.success
    : tokens.colors.primary;

  return (
    <Card
      style={styles.card}
      accessibilityLabel={`Today's goal ${info.todayText} ${info.targetText}, ${info.percent} percent${info.reached ? ', goal reached' : ''}`}
    >
      <View style={styles.row}>
        <ProgressRing
          progress={info.progress}
          size={96}
          strokeWidth={10}
          color={ringColor}
          accessibilityLabel={`Daily goal progress ${info.percent}%`}
        >
          <Text
            variant="heading"
            color={info.reached ? 'success' : 'text'}
            style={styles.percentText}
          >
            {`${info.percent}%`}
          </Text>
        </ProgressRing>

        <View style={styles.details}>
          <Text variant="caption" color="textMuted" style={styles.caption}>
            TODAY&apos;S GOAL
          </Text>
          <Text variant="title" color="text" numberOfLines={1}>
            {info.todayText}
          </Text>
          <Text
            variant="caption"
            color="textMuted"
            numberOfLines={1}
            style={styles.targetText}
          >
            {info.targetText}
          </Text>
          {info.reached && (
            <View style={styles.reachedRow}>
              <CheckIcon size={16} color={tokens.colors.success} />
              <Text
                variant="caption"
                color="success"
                style={styles.reachedLabel}
              >
                Goal reached!
              </Text>
            </View>
          )}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  percentText: {
    fontWeight: '700',
  },
  details: {
    flex: 1,
    marginLeft: spacing.lg,
  },
  caption: {
    letterSpacing: 0.6,
    fontWeight: '600',
    marginBottom: spacing.xs,
  },
  targetText: {
    marginTop: spacing.xs,
  },
  reachedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  reachedLabel: {
    marginLeft: spacing.xs,
    fontWeight: '600',
  },
});
