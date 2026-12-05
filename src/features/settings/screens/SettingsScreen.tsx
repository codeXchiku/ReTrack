import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Slot } from '@/core/registry';
import { spacing } from '@/core/theme';
import { Screen, Text } from '@/core/ui';
import pkg from '../../../../package.json';

/**
 * Scrollable Settings screen rendering registered `settings.sections` items
 * in order, followed by an offline version footer.
 */
export function SettingsScreen(): React.JSX.Element {
  return (
    <Screen
      scrollable
      contentContainerStyle={styles.content}
      accessibilityLabel="Settings Screen"
    >
      <Slot name="settings.sections" />

      <View style={styles.footer}>
        <Text variant="caption" color="textMuted" style={styles.footerText}>
          {`v${pkg.version} - 100% offline - no account`}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  footer: {
    alignItems: 'center',
    paddingTop: spacing.md,
  },
  footerText: {
    textAlign: 'center',
  },
});
