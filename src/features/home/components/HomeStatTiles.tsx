import React from 'react';
import { StyleSheet, View } from 'react-native';
import { navigateTo } from '@/core/navigation';
import { spacing, useTheme } from '@/core/theme';
import { Card, Text } from '@/core/ui';
import { CardsIcon, FlameIcon } from '@/core/ui/icons';
import { cardsDueTileText, streakTileText } from '../logic/homeText';

export interface HomeStatTilesProps {
  currentStreak: number;
  todayQualified: boolean;
  dueCount: number;
}

/**
 * Side-by-side summary tiles for current streak (links to Stats) and due flashcards (links to Review).
 */
export function HomeStatTiles({
  currentStreak,
  todayQualified,
  dueCount,
}: HomeStatTilesProps): React.JSX.Element {
  const { tokens } = useTheme();
  const streakCopy = streakTileText({
    current: currentStreak,
    todayQualified,
  });
  const dueCopy = cardsDueTileText(dueCount);

  return (
    <View style={styles.row}>
      <Card
        onPress={() => navigateTo('me', 'stats')}
        style={styles.tile}
        accessibilityLabel={`${streakCopy.title}${streakCopy.caption ? `, ${streakCopy.caption}` : ''}. Open stats`}
      >
        <View style={styles.tileHeader}>
          <FlameIcon
            size={20}
            color={
              currentStreak > 0
                ? tokens.colors.primary
                : tokens.colors.textMuted
            }
          />
          <Text variant="caption" color="textMuted" style={styles.tileTag}>
            STREAK
          </Text>
        </View>
        <Text
          variant="heading"
          color="text"
          numberOfLines={1}
          style={styles.tileValue}
        >
          {streakCopy.title}
        </Text>
        {streakCopy.caption ? (
          <Text variant="caption" color="textMuted" numberOfLines={2}>
            {streakCopy.caption}
          </Text>
        ) : null}
      </Card>

      <Card
        onPress={() => navigateTo('cards', 'review')}
        style={styles.tile}
        accessibilityLabel={`Cards due: ${dueCopy}. Open review`}
      >
        <View style={styles.tileHeader}>
          <CardsIcon
            size={20}
            color={
              dueCount > 0 ? tokens.colors.accent : tokens.colors.textMuted
            }
          />
          <Text variant="caption" color="textMuted" style={styles.tileTag}>
            CARDS
          </Text>
        </View>
        <Text
          variant="heading"
          color={dueCount > 0 ? 'text' : 'textMuted'}
          numberOfLines={1}
          style={styles.tileValue}
        >
          {dueCopy}
        </Text>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  tile: {
    flex: 1,
    minHeight: 92,
  },
  tileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  tileTag: {
    marginLeft: spacing.xs,
    letterSpacing: 0.6,
    fontWeight: '600',
  },
  tileValue: {
    marginBottom: spacing.xs,
  },
});
