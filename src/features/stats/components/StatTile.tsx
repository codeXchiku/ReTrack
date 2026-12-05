import React from 'react';
import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import { spacing } from '@/core/theme';
import { Card, Text } from '@/core/ui';

export interface StatTileProps {
  label: string;
  value: string;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/**
 * Pure UI stat metric tile displaying a numeric/duration value and caption.
 */
export function StatTile({
  label,
  value,
  style,
  accessibilityLabel,
}: StatTileProps): React.JSX.Element {
  return (
    <Card
      style={[styles.tile, style]}
      accessibilityLabel={accessibilityLabel ?? `${label}: ${value}`}
    >
      <Text variant="title" color="text" numberOfLines={1}>
        {value}
      </Text>
      <Text
        variant="caption"
        color="textMuted"
        numberOfLines={2}
        style={styles.label}
      >
        {label}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    padding: spacing.md,
    justifyContent: 'space-between',
    minHeight: 76,
  },
  label: {
    marginTop: spacing.xs,
  },
});
