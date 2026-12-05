import React from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing, useTheme } from '@/core/theme';
import { Card } from '@/core/ui';

/**
 * Skeleton placeholder blocks rendered while stats take >= 200ms to load.
 */
export function StatsSkeleton(): React.JSX.Element {
  const { tokens } = useTheme();
  const blockStyle = {
    backgroundColor: tokens.colors.surfaceAlt,
    borderRadius: tokens.radii.sm,
  };

  return (
    <View style={styles.container} accessibilityLabel="Loading stats">
      <Card style={styles.card}>
        <View style={[styles.captionBlock, blockStyle]} />
        <View style={[styles.totalBlock, blockStyle]} />
        <View style={[styles.chartBlock, blockStyle]} />
      </Card>

      <Card style={styles.card}>
        <View style={[styles.captionBlock, blockStyle]} />
        <View style={[styles.barBlock, blockStyle]} />
        <View style={[styles.legendBlock, blockStyle]} />
      </Card>

      <Card style={styles.card}>
        <View style={[styles.captionBlock, blockStyle]} />
        <View style={[styles.gridBlock, blockStyle]} />
      </Card>

      <View style={styles.tilesRow}>
        <Card style={styles.tileSkeleton}>
          <View style={[styles.tileValue, blockStyle]} />
          <View style={[styles.tileLabel, blockStyle]} />
        </Card>
        <Card style={styles.tileSkeleton}>
          <View style={[styles.tileValue, blockStyle]} />
          <View style={[styles.tileLabel, blockStyle]} />
        </Card>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  card: {
    gap: spacing.md,
  },
  captionBlock: {
    height: 14,
    width: 110,
  },
  totalBlock: {
    height: 36,
    width: 140,
  },
  chartBlock: {
    height: 140,
    width: '100%',
  },
  barBlock: {
    height: 14,
    width: '100%',
  },
  legendBlock: {
    height: 56,
    width: '100%',
  },
  gridBlock: {
    height: 120,
    width: '100%',
  },
  tilesRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  tileSkeleton: {
    flex: 1,
    gap: spacing.sm,
    minHeight: 76,
  },
  tileValue: {
    height: 24,
    width: 64,
  },
  tileLabel: {
    height: 14,
    width: 96,
  },
});
