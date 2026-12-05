import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing } from '@/core/theme';
import {
  BottomSheet,
  Button,
  SettingsRow,
  SettingsSection,
  Text,
} from '@/core/ui';
import pkg from '../../../../package.json';

/**
 * About settings section displaying version and offline data storage details.
 */
export function AboutSection(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const [sheetVisible, setSheetVisible] = useState(false);
  const versionLabel = `v${pkg.version}`;

  return (
    <>
      <SettingsSection title="About" accessibilityLabel="About section">
        <SettingsRow
          label="Version"
          value={versionLabel}
          accessibilityLabel={`Version, ${versionLabel}`}
        />
        <SettingsRow
          label="How your data is stored"
          showChevron
          onPress={() => setSheetVisible(true)}
          accessibilityLabel="How your data is stored"
        />
      </SettingsSection>

      <BottomSheet
        visible={sheetVisible}
        onClose={() => setSheetVisible(false)}
        accessibilityLabel="How your data is stored sheet"
      >
        <View
          style={[
            styles.sheetContent,
            { paddingBottom: Math.max(spacing.md, insets.bottom) },
          ]}
        >
          <Text variant="title" color="text">
            How your data is stored
          </Text>
          <Text variant="body" color="textMuted">
            Study Dojo is 100% offline. Everything you create — focus sessions,
            flashcards, subjects, and preferences — is stored only on this phone.
          </Text>
          <Text variant="body" color="textMuted">
            There is no account, no cloud sync, and no tracking. Any backups you
            create are plain files on your device that you control completely.
          </Text>
          <Button
            title="Got it"
            variant="primary"
            onPress={() => setSheetVisible(false)}
            accessibilityLabel="Close data storage explanation"
          />
        </View>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  sheetContent: {
    gap: spacing.md,
  },
});
