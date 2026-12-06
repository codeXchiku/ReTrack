import { createSetting, type Setting } from '@/core/storage';

export const lastExportAtSetting: Setting<number | null> =
  createSetting<number | null>('backup.lastExportAt', null);
