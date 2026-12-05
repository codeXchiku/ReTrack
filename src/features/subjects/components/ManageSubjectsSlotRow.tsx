import React from 'react';
import { navigateToScreen } from '@/core/navigation';
import { SettingsRow, SettingsSection } from '@/core/ui';

/**
 * Settings slot section allowing navigation to the ManageSubjects screen.
 */
export function ManageSubjectsSlotRow(): React.JSX.Element {
  return (
    <SettingsSection title="Subjects">
      <SettingsRow
        label="Manage subjects"
        showChevron
        onPress={() => navigateToScreen('ManageSubjects')}
        accessibilityLabel="Manage subjects"
      />
    </SettingsSection>
  );
}
