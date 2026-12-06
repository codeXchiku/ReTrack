import React, { useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing, useTheme } from '@/core/theme';
import { Button, Card, Celebration, Text } from '@/core/ui';
import { CheckIcon, FlameIcon } from '@/core/ui/icons';
import { sessionSummary } from '../logic/queue';
import type { Rating } from '../logic/types';

export type ReviewSummaryViewProps = {
  results: readonly Rating[];
  onDone: () => void;
};

let summaryCounter = 0;

/**
 * End-of-session summary showing Forgot/Hard/Easy breakdown, accuracy percentage,
 * conditional celebration (>= 70% accuracy on >= 5 cards), and Done action.
 */
export function ReviewSummaryView({
  results,
  onDone,
}: ReviewSummaryViewProps): React.JSX.Element {
  const { tokens, isDark } = useTheme();
  const celebrationKeyRef = useRef<string | null>(null);
  if (celebrationKeyRef.current === null) {
    summaryCounter += 1;
    celebrationKeyRef.current = `review-summary-${summaryCounter}`;
  }

  const summary = useMemo(() => sessionSummary(results), [results]);
  const shouldCelebrate = summary.accuracyPct >= 70 && summary.total >= 5;
  const badgeIconColor = shouldCelebrate
    ? tokens.colors.primary
    : tokens.colors.success;
  const accuracyColor =
    summary.accuracyPct >= 70 ? 'success' : isDark ? 'text' : 'text';

  return (
    <View style={styles.root} accessibilityLabel="Review summary">
      {shouldCelebrate && (
        <Celebration runKey={celebrationKeyRef.current} />
      )}

      <View
        style={[
          styles.badgeCircle,
          {
            backgroundColor: tokens.colors.surface,
            borderColor: badgeIconColor,
            borderRadius: tokens.radii.pill,
          },
        ]}
      >
        {shouldCelebrate ? (
          <FlameIcon size={40} color={tokens.colors.primary} />
        ) : (
          <CheckIcon size={40} color={tokens.colors.success} strokeWidth={2.5} />
        )}
      </View>

      <Text variant="title" color="text" style={styles.title}>
        Review complete
      </Text>

      <Text variant="display" color={accuracyColor} style={styles.accuracyValue}>
        {summary.accuracyPct}%
      </Text>
      <Text variant="body" color="textMuted" style={styles.accuracyCaption}>
        {summary.total === 1
          ? 'Accuracy across 1 answer'
          : `Accuracy across ${summary.total} answers`}
      </Text>

      <View style={styles.metricsRow}>
        <Card style={styles.metricCard}>
          <Text variant="title" color="danger">
            {summary.forgot}
          </Text>
          <Text variant="caption" color="textMuted" style={styles.metricLabel}>
            Forgot
          </Text>
        </Card>

        <Card style={styles.metricCard}>
          <Text variant="title" color={isDark ? 'primary' : 'text'}>
            {summary.hard}
          </Text>
          <Text variant="caption" color="textMuted" style={styles.metricLabel}>
            Hard
          </Text>
        </Card>

        <Card style={styles.metricCard}>
          <Text variant="title" color="success">
            {summary.easy}
          </Text>
          <Text variant="caption" color="textMuted" style={styles.metricLabel}>
            Easy
          </Text>
        </Card>
      </View>

      <Button
        title="Done"
        onPress={onDone}
        size="lg"
        accessibilityLabel="Done reviewing"
        style={styles.doneButton}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
  },
  badgeCircle: {
    width: 84,
    height: 84,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  title: {
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  accuracyValue: {
    marginBottom: spacing.xs,
  },
  accuracyCaption: {
    marginBottom: spacing.xxl,
    textAlign: 'center',
  },
  metricsRow: {
    flexDirection: 'row',
    width: '100%',
    gap: spacing.sm,
    marginBottom: spacing.xxxl,
  },
  metricCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
  },
  metricLabel: {
    marginTop: spacing.xs,
  },
  doneButton: {
    width: '100%',
  },
});
