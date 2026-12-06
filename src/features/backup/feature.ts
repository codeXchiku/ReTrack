import type { FeatureManifest } from '@/core/registry/types';
import { BackupSection } from './components/BackupSection';

export const manifest: FeatureManifest = {
  id: 'backup',
  slots: {
    'settings.sections': [
      {
        id: 'backup.section',
        order: 50,
        component: BackupSection,
      },
    ],
  },
};
