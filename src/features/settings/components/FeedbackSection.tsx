import React from 'react';
import { hapticsEnabledSetting, soundEnabledSetting } from '@/core/prefs';
import { SettingsRow, SettingsSection, Toggle } from '@/core/ui';

/**
 * Feedback settings section for vibration and session alert sound toggles.
 */
export function FeedbackSection(): React.JSX.Element {
  const hapticsEnabled = hapticsEnabledSetting.useValue();
  const soundEnabled = soundEnabledSetting.useValue();

  return (
    <SettingsSection title="Feedback" accessibilityLabel="Feedback section">
      <SettingsRow
        label="Vibration"
        right={
          <Toggle
            value={hapticsEnabled}
            onValueChange={val => hapticsEnabledSetting.set(val)}
            accessibilityLabel="Vibration"
          />
        }
      />
      <SettingsRow
        label="Alert sound"
        caption="Applies to the next session alert"
        right={
          <Toggle
            value={soundEnabled}
            onValueChange={val => soundEnabledSetting.set(val)}
            accessibilityLabel="Alert sound"
          />
        }
      />
    </SettingsSection>
  );
}
