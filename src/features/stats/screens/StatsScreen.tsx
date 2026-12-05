import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { navigateTo } from '@/core/navigation';
import { spacing } from '@/core/theme';
import { Card, Screen, Text } from '@/core/ui';
import { StatsEmptyState } from '../components/StatsEmptyState';
import { StatsSkeleton } from '../components/StatsSkeleton';
import { StatTile } from '../components/StatTile';
import { StreakGrid } from '../components/StreakGrid';
import { SubjectSplitBar } from '../components/SubjectSplitBar';
import { WeekBarChart } from '../components/WeekBarChart';
import { useStats } from '../hooks/useStats';
import { formatStatsDuration } from '../logic/aggregate';

export const SKELETON_DELAY_MS = 200;

/**
 * Scrollable Stats screen displaying weekly focus bars, subject split,
 * 4-week streak grid, and summary stat tiles.
 */
export function StatsScreen(): React.JSX.Element {
  const stats = useStats();
  const [showSkeleton, setShowSkeleton] = useState(false);

  useEffect(() => {
    if (stats.status !== 'loading') {
      setShowSkeleton(false);
      return;
    }

    const timerId = setTimeout(() => {
      setShowSkeleton(true);
    }, SKELETON_DELAY_MS);

    return () => {
      clearTimeout(timerId);
    };
  }, [stats.status]);

  if (stats.status === 'loading') {
    return (
      <Screen
        scrollable
        contentContainerStyle={styles.content}
        accessibilityLabel="Stats Screen"
      >
        {showSkeleton ? <StatsSkeleton /> : null}
      </Screen>
    );
  }

  if (stats.status === 'empty') {
    return (
      <Screen
        contentContainerStyle={styles.emptyContainer}
        accessibilityLabel="Stats Screen"
      >
        <StatsEmptyState onStartFocus={() => navigateTo('focus')} />
      </Screen>
    );
  }

  return (
    <Screen
      scrollable
      contentContainerStyle={styles.content}
      accessibilityLabel="Stats Screen"
    >
      <Card style={styles.sectionCard}>
        <Text variant="caption" color="textMuted" style={styles.sectionLabel}>
          THIS WEEK
        </Text>
        <Text variant="display" color="text" style={styles.bigTotal}>
          {formatStatsDuration(stats.weekTotalSecs)}
        </Text>
        <WeekBarChart
          bars={stats.weekBars}
          weekTotalSecs={stats.weekTotalSecs}
        />
      </Card>

      <Card style={styles.sectionCard}>
        <Text variant="caption" color="textMuted" style={styles.sectionLabel}>
          BY SUBJECT
        </Text>
        <SubjectSplitBar segments={stats.split} />
      </Card>

      <Card style={styles.sectionCard}>
        <Text variant="caption" color="textMuted" style={styles.sectionLabel}>
          STREAK (last 4 weeks)
        </Text>
        <StreakGrid grid={stats.grid} />
      </Card>

      <View style={styles.tilesGrid}>
        <View style={styles.tilesRow}>
          <StatTile
            label="Cards mastered"
            value={String(stats.tiles.cardsMastered)}
          />
          <StatTile
            label="Best streak (days)"
            value={String(stats.tiles.bestStreak)}
          />
        </View>
        <View style={styles.tilesRow}>
          <StatTile
            label="Current streak"
            value={String(stats.tiles.currentStreak)}
          />
          <StatTile
            label="Total focus time"
            value={formatStatsDuration(stats.tiles.totalFocusedSecs)}
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  sectionCard: {
    gap: spacing.sm,
  },
  sectionLabel: {
    letterSpacing: 0.6,
  },
  bigTotal: {
    marginBottom: spacing.xs,
  },
  tilesGrid: {
    gap: spacing.md,
  },
  tilesRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
});
