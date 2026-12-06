import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTheme } from '@/core/theme';
import { SettingsRow, SettingsSection } from '@/core/ui';
import { lastExportAtSetting } from '../data/backupKeys';
import { formatLastBackupCaption } from '../logic/backupFormat';
import { exportBackup, importBackup } from '../services/backupService';

/**
 * Settings slot section ("Your data") exposing backup export and import actions.
 */
export function BackupSection(): React.JSX.Element {
  const { tokens } = useTheme();
  const lastExportAt = lastExportAtSetting.useValue();
  const [busyAction, setBusyAction] = useState<'export' | 'import' | null>(null);

  const isBusy = busyAction !== null;

  const handleExport = async () => {
    if (isBusy) {
      return;
    }
    setBusyAction('export');
    try {
      await exportBackup();
    } finally {
      setBusyAction(null);
    }
  };

  const handleImport = async () => {
    if (isBusy) {
      return;
    }
    setBusyAction('import');
    try {
      await importBackup();
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <SettingsSection title="Your data">
      <SettingsRow
        label="Export backup"
        caption={formatLastBackupCaption(lastExportAt)}
        onPress={handleExport}
        disabled={isBusy}
        showChevron={busyAction !== 'export'}
        right={
          busyAction === 'export' ? (
            <ActivityIndicator size="small" color={tokens.colors.primary} />
          ) : undefined
        }
        accessibilityLabel={`Export backup, ${formatLastBackupCaption(lastExportAt)}`}
      />
      <View
        style={[styles.divider, { backgroundColor: tokens.colors.border }]}
      />
      <SettingsRow
        label="Import backup"
        destructive
        onPress={handleImport}
        disabled={isBusy}
        showChevron={busyAction !== 'import'}
        right={
          busyAction === 'import' ? (
            <ActivityIndicator size="small" color={tokens.colors.danger} />
          ) : undefined
        }
        accessibilityLabel="Import backup"
      />
    </SettingsSection>
  );
}

const styles = StyleSheet.create({
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
  },
});
