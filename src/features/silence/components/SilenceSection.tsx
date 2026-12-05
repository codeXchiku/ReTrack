import React from 'react';
import { StyleSheet, View } from 'react-native';
import { silenceDefaultSetting } from '@/core/prefs';
import { spacing, useTheme } from '@/core/theme';
import {
  Button,
  SettingsRow,
  SettingsSection,
  Text,
  Toggle,
} from '@/core/ui';
import { dnd } from '../native/DndModule';
import { useSilenceStore } from '../store/silenceStore';

/**
 * Self-contained Silence settings section contributed to `settings.sections`.
 */
export function SilenceSection(): React.JSX.Element {
  const { tokens } = useTheme();
  const silenceDefault = silenceDefaultSetting.useValue();
  const granted = useSilenceStore(s => s.granted);

  const accessControls = (
    <View style={styles.accessControls}>
      <View
        style={[
          styles.statusChip,
          {
            borderRadius: tokens.radii.pill,
            backgroundColor: tokens.colors.surfaceAlt,
            borderColor: granted ? tokens.colors.success : tokens.colors.danger,
          },
        ]}
      >
        <Text
          variant="caption"
          style={[
            styles.statusText,
            {
              color: granted ? tokens.colors.success : tokens.colors.danger,
            },
          ]}
        >
          {granted ? 'GRANTED' : 'NOT GRANTED'}
        </Text>
      </View>
      {!granted && (
        <Button
          title="Fix"
          variant="secondary"
          size="md"
          onPress={() => {
            dnd.openPolicyAccessSettings().catch(() => {});
          }}
          accessibilityLabel="Fix Do Not Disturb access"
          style={styles.fixButton}
        />
      )}
    </View>
  );

  return (
    <SettingsSection
      title="Silence"
      footer="Android only. Calls and alarms from your priority list still come through."
      accessibilityLabel="Silence Settings Section"
    >
      <SettingsRow
        label="Silence notifications while focusing"
        right={
          <Toggle
            value={silenceDefault}
            onValueChange={val => silenceDefaultSetting.set(val)}
            accessibilityLabel="Silence notifications while focusing"
          />
        }
      />
      <SettingsRow label="Do Not Disturb access" right={accessControls} />
    </SettingsSection>
  );
}

const styles = StyleSheet.create({
  accessControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  statusChip: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
  },
  statusText: {
    fontWeight: '700',
  },
  fixButton: {
    minWidth: 64,
  },
});
