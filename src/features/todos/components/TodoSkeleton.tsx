import React from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing, useTheme } from '@/core/theme';

export interface TodoSkeletonProps {
  rows?: number;
}

/**
 * Lightweight placeholder skeleton shown only when loading takes longer than 200ms.
 */
export function TodoSkeleton({ rows = 3 }: TodoSkeletonProps): React.JSX.Element {
  const { tokens } = useTheme();
  const items = Array.from({ length: rows }, (_, index) => index);

  return (
    <View style={styles.container} accessibilityLabel="Loading to-dos">
      {items.map(idx => (
        <View
          key={idx}
          style={[
            styles.row,
            {
              backgroundColor: tokens.colors.surfaceAlt,
              borderRadius: tokens.radii.md,
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  row: {
    height: 56,
    opacity: 0.6,
  },
});
