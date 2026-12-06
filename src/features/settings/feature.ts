import type React from 'react';
import type { FeatureManifest } from '@/core/registry/types';
import { UserIcon } from '@/core/ui';
import { AboutSection } from './components/AboutSection';
import { AppearanceSection } from './components/AppearanceSection';
import { FeedbackSection } from './components/FeedbackSection';
import { GoalExamStep } from './components/GoalExamStep';
import { GoalSection } from './components/GoalSection';
import { settingsBackupProvider } from './data/backupProvider';
import { SettingsScreen } from './screens/SettingsScreen';

export const manifest: FeatureManifest = {
  id: 'settings',
  backup: settingsBackupProvider,
  tabs: [
    {
      id: 'me',
      title: 'Me',
      order: 40,
      icon: UserIcon,
    },
  ],
  subTabs: [
    {
      tabId: 'me',
      id: 'settings',
      title: 'Settings',
      order: 20,
      component: SettingsScreen,
    },
  ],
  slots: {
    'settings.sections': [
      {
        id: 'settings.goal',
        order: 5,
        component: GoalSection,
      },
      {
        id: 'settings.feedback',
        order: 30,
        component: FeedbackSection,
      },
      {
        id: 'settings.appearance',
        order: 40,
        component: AppearanceSection,
      },
      {
        id: 'settings.about',
        order: 90,
        component: AboutSection,
      },
    ],
    'onboarding.steps': [
      {
        id: 'settings.onboarding',
        order: 30,
        component: GoalExamStep as React.ComponentType<Record<string, unknown>>,
      },
    ],
  },
};
