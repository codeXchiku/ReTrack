import type { FeatureManifest } from '@/core/registry/types';
import { sessionsBackupProvider } from './data/backupProvider';
import {
  setupSessionsListeners,
  useSessionsStore,
} from './store/sessionsStore';

export const manifest: FeatureManifest = {
  id: 'sessions',
  backup: sessionsBackupProvider,
  init: async () => {
    setupSessionsListeners();
    await useSessionsStore.getState().refresh();
  },
};
