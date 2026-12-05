import React from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing, type ThemeMode, useTheme } from '@/core/theme';
import { SegmentedControl, type SegmentOption, SettingsSection } from '@/core/ui';

const THEME_OPTIONS: SegmentOption<ThemeMode>[] = [
  { id: 'system', label: 'System' },
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
];

/**
 * Appearance settings section controlling System / Dark / Light theme mode.
 */
export function AppearanceSection(): React.JSX.Element {
  const { mode, setMode } = useTheme();

  return (
    <SettingsSection title="Appearance" accessibilityLabel="Appearance section">
      <View style={styles.controlWrap}>
        <SegmentedControl
          options={THEME_OPTIONS}
          selectedId={mode}
          onSelect={nextMode => setMode(nextMode)}
          accessibilityLabel="Theme mode selector"
        />
      </View>
    </SettingsSection>
  );
}

const styles = StyleSheet.create({
  controlWrap: {
    padding: spacing.md,
  },
});
