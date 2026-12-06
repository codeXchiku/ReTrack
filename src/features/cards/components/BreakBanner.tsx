import React from 'react';
import { StyleSheet, View } from 'react-native';
import { radii, spacing, useTheme } from '@/core/theme';
import { Button, Text } from '@/core/ui';
import { useFocusActive, useRemainingMs } from '@/features/focus';
import { getBreakBannerState } from '../logic/breakReview';

export type BreakBannerProps = {
  onBack: () => void;
};

/**
 * Live countdown banner rendered above `ReviewSession` in `QuickReviewScreen`.
 * Transitions to "Break is over" with a "Back to timer" action when the break phase ends.
 */
export function BreakBanner({ onBack }: BreakBannerProps): React.JSX.Element {
  const { tokens, isDark } = useTheme();
  const active = useFocusActive();
  const remainingMs = useRemainingMs();

  const bannerState = getBreakBannerState({ active, remainingMs });

  if (bannerState.kind === 'over') {
    return (
      <View
        accessibilityLabel="Break is over"
        style={[
          styles.banner,
          styles.overBanner,
          {
            backgroundColor: tokens.colors.surface,
            borderColor: tokens.colors.primary,
            borderRadius: radii.md,
          },
        ]}
      >
        <Text
          variant="heading"
          color={isDark ? 'primary' : 'text'}
          style={styles.overText}
        >
          Break is over
        </Text>
        <Button
          title="Back to timer"
          variant="primary"
          size="md"
          onPress={onBack}
          accessibilityLabel="Back to timer"
          style={styles.backButton}
        />
      </View>
    );
  }

  return (
    <View
      accessibilityLabel={`Break ends in ${bannerState.formattedRemaining}`}
      style={[
        styles.banner,
        styles.runningBanner,
        {
          backgroundColor: tokens.colors.surface,
          borderColor: tokens.colors.success,
          borderRadius: radii.md,
        },
      ]}
    >
      <View
        style={[styles.statusDot, { backgroundColor: tokens.colors.success }]}
      />
      <Text variant="heading" color="success" style={styles.runningText}>
        Break ends in {bannerState.formattedRemaining}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    width: '100%',
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
  },
  runningBanner: {
    justifyContent: 'center',
    minHeight: 48,
  },
  overBanner: {
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 56,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: radii.pill,
    marginRight: spacing.sm,
  },
  runningText: {
    fontVariant: ['tabular-nums'],
  },
  overText: {
    flexShrink: 1,
  },
  backButton: {
    minHeight: 44,
  },
});
