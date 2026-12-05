import React, { useCallback } from 'react';
import { StyleSheet } from 'react-native';
import { navigateToScreen } from '@/core/navigation';
import { spacing } from '@/core/theme';
import { Button, Card, Text } from '@/core/ui';
import { useAvailableNewCount, useDueCount } from '../data/hooks';
import {
  breakCount,
  formatBreakButtonTitle,
  formatBreakCardTitle,
} from '../logic/breakReview';

/**
 * Slot card plugged into `focus.breakPanel` offering up to 5 due/new flashcards during Pomodoro breaks.
 */
export function BreakReviewCard(): React.JSX.Element {
  const due = useDueCount();
  const availableNew = useAvailableNewCount();
  const count = breakCount(due, availableNew);

  const handleOpenQuickReview = useCallback(() => {
    navigateToScreen('QuickReview');
  }, []);

  if (count <= 0) {
    return (
      <Card style={styles.emptyCard} accessibilityLabel="No cards due">
        <Text variant="body" color="textMuted" style={styles.emptyText}>
          No cards due. Nice work!
        </Text>
      </Card>
    );
  }

  const buttonTitle = formatBreakButtonTitle(count);

  return (
    <Card style={styles.card} accessibilityLabel="Break quick review prompt">
      <Text variant="heading" color="text" style={styles.title}>
        {formatBreakCardTitle(count)}
      </Text>
      <Button
        title={buttonTitle}
        variant="primary"
        size="md"
        onPress={handleOpenQuickReview}
        accessibilityLabel={buttonTitle}
        style={styles.button}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    marginTop: spacing.md,
    alignItems: 'stretch',
  },
  emptyCard: {
    width: '100%',
    marginTop: spacing.md,
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  title: {
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  emptyText: {
    textAlign: 'center',
  },
  button: {
    alignSelf: 'stretch',
  },
});
