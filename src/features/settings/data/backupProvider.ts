import type { Db } from '@/core/db';
import type { BackupProvider } from '@/core/registry/types';
import { getJSON, listKeys, remove, setJSON } from '@/core/storage';

const EXACT_ALLOWLIST = new Set<string>([
  'onboarding.done',
  'focus.lastConfig',
  'cards.lastSubjectId',
  'prefs.themeMode',
  'prefs.hapticsEnabled',
  'prefs.soundEnabled',
  'prefs.silenceDefault',
]);

const FORBIDDEN_KEY = 'focus.activeState';

export type SettingsValidationResult =
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; reason: string };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Returns true if the given MMKV key is part of the backup allow-list.
 * Explicitly excludes `focus.activeState` and all non-settings keys.
 */
export function isAllowListedSettingsKey(key: string): boolean {
  if (key === FORBIDDEN_KEY) {
    return false;
  }
  if (EXACT_ALLOWLIST.has(key)) {
    return true;
  }
  return key.startsWith('settings.');
}

/**
 * Validates allow-listed MMKV key values. Unknown extra keys or `focus.activeState`
 * are ignored cleanly so backups remain forward-compatible and active focus state is never overwritten.
 */
export function validateSettingsBackup(
  data: unknown,
): SettingsValidationResult {
  if (!isPlainObject(data)) {
    return { ok: false, reason: 'settings payload must be an object' };
  }

  const result: Record<string, unknown> = {};

  for (const [key, val] of Object.entries(data)) {
    if (!isAllowListedSettingsKey(key)) {
      continue;
    }

    switch (key) {
      case 'onboarding.done':
      case 'prefs.hapticsEnabled':
      case 'prefs.soundEnabled':
      case 'prefs.silenceDefault':
        if (typeof val !== 'boolean') {
          return { ok: false, reason: `${key} must be a boolean` };
        }
        result[key] = val;
        break;
      case 'prefs.themeMode':
        if (val !== 'system' && val !== 'dark' && val !== 'light') {
          return {
            ok: false,
            reason: 'prefs.themeMode must be system, dark, or light',
          };
        }
        result[key] = val;
        break;
      case 'cards.lastSubjectId':
        if (val !== null && typeof val !== 'string') {
          return {
            ok: false,
            reason: 'cards.lastSubjectId must be null or string',
          };
        }
        result[key] = val;
        break;
      case 'settings.dailyGoalMin':
        if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) {
          return {
            ok: false,
            reason: 'settings.dailyGoalMin must be a positive number',
          };
        }
        result[key] = val;
        break;
      case 'settings.examName':
      case 'settings.examDate':
        if (typeof val !== 'string') {
          return { ok: false, reason: `${key} must be a string` };
        }
        result[key] = val;
        break;
      case 'focus.lastConfig':
        if (val !== null && !isPlainObject(val)) {
          return {
            ok: false,
            reason: 'focus.lastConfig must be null or an object',
          };
        }
        result[key] = val;
        break;
      default:
        result[key] = val;
        break;
    }
  }

  return { ok: true, value: result };
}

/**
 * Reads all allow-listed MMKV keys currently stored on device.
 */
export function exportSettingsSnapshot(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const keys = listKeys().sort();

  for (const key of keys) {
    if (!isAllowListedSettingsKey(key)) {
      continue;
    }
    const parsed = getJSON<unknown>(key);
    if (parsed !== undefined) {
      out[key] = parsed;
    }
  }

  return out;
}

/**
 * Applies validated settings to MMKV.
 * Must be called ONLY after the database restore transaction has committed.
 */
export function applySettingsSnapshot(data: unknown): void {
  const validated = validateSettingsBackup(data);
  if (!validated.ok) {
    throw new Error(`Invalid settings backup data: ${validated.reason}`);
  }

  // Clear previously set allow-listed keys that are absent from the backup.
  const existingKeys = listKeys();
  for (const existingKey of existingKeys) {
    if (
      isAllowListedSettingsKey(existingKey) &&
      !(existingKey in validated.value)
    ) {
      remove(existingKey);
    }
  }

  for (const [key, val] of Object.entries(validated.value)) {
    if (isAllowListedSettingsKey(key)) {
      setJSON(key, val);
    }
  }
}

export const settingsBackupProvider: BackupProvider = {
  id: 'settings',
  order: 40,

  async export(): Promise<Record<string, unknown>> {
    return exportSettingsSnapshot();
  },

  async clear(_db: Db): Promise<void> {
    // MMKV is never cleared inside the SQLite transaction; changes are applied only after commit.
  },

  async import(data: unknown, _db: Db): Promise<void> {
    // Validate inside transaction so invalid settings still trigger rollback;
    // actual MMKV writes happen via applySettingsSnapshot after commit.
    const validated = validateSettingsBackup(data);
    if (!validated.ok) {
      throw new Error(`Invalid settings backup data: ${validated.reason}`);
    }
  },
};
