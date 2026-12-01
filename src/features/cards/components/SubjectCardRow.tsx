import React, { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { spacing, useTheme } from '@/core/theme';
import { Text } from '@/core/ui';
import type { CardStatusKind } from '../logic/cardStatus';
import type { Card } from '../logic/types';

export const CARD_ROW_BASE_HEIGHT = 76;
export const CARD_ROW_GAP = 10;

export interface SubjectCardRowProps {
  card: Card;
  statusLabel: string;
  statusKind: CardStatusKind;
  rowHeight: number;
  onPress: (cardId: string) => void;
}

function SubjectCardRowBase({
  card,
  statusLabel,
  statusKind,
  rowHeight,
  onPress,
}: SubjectCardRowProps): React.JSX.Element {
  const { tokens } = useTheme();

  const handlePress = useCallback(() => {
    onPress(card.id);
  }, [card.id, onPress]);

  let badgeBg: string = tokens.colors.surfaceAlt;
  let badgeBorder: string = tokens.colors.border;
  let badgeTextColor: string = tokens.colors.textMuted;

  if (statusKind === 'due') {
    badgeBg = tokens.colors.primary;
    badgeBorder = tokens.colors.primary;
    badgeTextColor = tokens.colors.onPrimary;
  } else if (statusKind === 'new') {
    badgeBg = tokens.colors.surfaceAlt;
    badgeBorder = tokens.colors.success;
    badgeTextColor = tokens.colors.success;
  }

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={`${card.front}, status ${statusLabel}`}
      style={({ pressed }) => [
        styles.row,
        {
          height: rowHeight,
          backgroundColor: pressed
            ? tokens.colors.surfaceAlt
            : tokens.colors.surface,
          borderColor: tokens.colors.border,
          borderRadius: tokens.radii.md,
        },
      ]}
    >
      <Text
        variant="body"
        color="text"
        numberOfLines={2}
        ellipsizeMode="tail"
        style={styles.frontText}
      >
        {card.front}
      </Text>
      <View
        style={[
          styles.badge,
          {
            backgroundColor: badgeBg,
            borderColor: badgeBorder,
            borderRadius: tokens.radii.pill,
          },
        ]}
      >
        <Text
          variant="caption"
          numberOfLines={1}
          style={[styles.badgeText, { color: badgeTextColor }]}
        >
          {statusLabel}
        </Text>
      </View>
    </Pressable>
  );
}

export const SubjectCardRow = React.memo(SubjectCardRowBase);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderWidth: 1,
    minHeight: 44,
  },
  frontText: {
    flex: 1,
    marginRight: spacing.md,
  },
  badge: {
    flexShrink: 0,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontWeight: '600',
  },
});
