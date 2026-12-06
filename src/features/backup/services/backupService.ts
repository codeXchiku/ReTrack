import RNFS from 'react-native-fs';
import {
  errorCodes,
  isErrorWithCode,
  keepLocalCopy,
  pick,
} from '@react-native-documents/picker';
import Share from 'react-native-share';
import { getDb, getLatestMigrationId, migrations } from '@/core/db';
import { eventBus } from '@/core/events';
import { navigateTo } from '@/core/navigation';
import { getBackupProviders } from '@/core/registry';
import { confirm, showToast } from '@/core/ui';
import { validateCardsBackup } from '@/features/cards';
import { focusController } from '@/features/focus';
import { validateSessionsBackup } from '@/features/sessions';
import {
  applySettingsSnapshot,
  validateSettingsBackup,
} from '@/features/settings';
import { validateSubjectsBackup } from '@/features/subjects';
import { collectProviderExports, runBackupRestore } from '../data/backupEngine';
import { lastExportAtSetting } from '../data/backupKeys';
import {
  type BackupSummary,
  type BackupValidatorFn,
  buildBackup,
  formatBackupErrorMessage,
  formatBackupFileName,
  formatConfirmMessage,
  MAX_BACKUP_BYTES,
  parseBackup,
  summarize,
} from '../logic/backupFormat';

export interface ExportBackupResult {
  ok: boolean;
  cancelled?: boolean;
  fileName?: string;
  durationMs?: number;
}

export interface ImportBackupResult {
  ok: boolean;
  cancelled?: boolean;
  summary?: BackupSummary;
  durationMs?: number;
}

let devFailMidImport = false;

/**
 * DEV-only toggle to inject a failure mid-import transaction for rollback verification.
 */
export function setDevFailMidImport(enabled: boolean): void {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    devFailMidImport = enabled;
  }
}

export function getDevFailMidImport(): boolean {
  return typeof __DEV__ !== 'undefined' && __DEV__ ? devFailMidImport : false;
}

function getBuiltInValidators(): Record<string, BackupValidatorFn> {
  const getKnownSubjects = (
    allData: Record<string, unknown>,
  ): Set<string> | undefined => {
    if (!Array.isArray(allData.subjects)) {
      return undefined;
    }
    const ids = new Set<string>();
    for (const item of allData.subjects) {
      if (
        typeof item === 'object' &&
        item !== null &&
        'id' in item &&
        typeof (item as { id: unknown }).id === 'string'
      ) {
        ids.add((item as { id: string }).id);
      }
    }
    return ids;
  };

  return {
    subjects: data => {
      const res = validateSubjectsBackup(data);
      return res.ok ? { ok: true } : { ok: false, reason: res.reason };
    },
    sessions: (data, allData) => {
      const res = validateSessionsBackup(data, getKnownSubjects(allData));
      return res.ok ? { ok: true } : { ok: false, reason: res.reason };
    },
    cards: (data, allData) => {
      const res = validateCardsBackup(data, getKnownSubjects(allData));
      return res.ok ? { ok: true } : { ok: false, reason: res.reason };
    },
    settings: data => {
      const res = validateSettingsBackup(data);
      return res.ok ? { ok: true } : { ok: false, reason: res.reason };
    },
  };
}

async function unlinkIfExists(path: string | null): Promise<void> {
  if (!path) {
    return;
  }
  try {
    const fileExists = await RNFS.exists(path);
    if (fileExists) {
      await RNFS.unlink(path);
    }
  } catch {
    // Cleanup errors should not mask user outcome
  }
}

async function buildBackupJson(nowMs: number): Promise<{
  fileName: string;
  json: string;
}> {
  const db = getDb();
  const providers = getBackupProviders();
  const [providersData, latestMigration] = await Promise.all([
    collectProviderExports(providers),
    getLatestMigrationId(db),
  ]);
  const schemaVersion = latestMigration ?? migrations.length;
  const envelope = buildBackup(providersData, schemaVersion, nowMs);
  return {
    fileName: formatBackupFileName(nowMs),
    json: JSON.stringify(envelope),
  };
}

/**
 * Exports all registered providers to a temporary JSON file in the cache directory,
 * opens the Android system share sheet, records `backup.lastExportAt`, and removes
 * the temporary cache file afterwards.
 */
export async function exportBackup(
  nowMs: number = Date.now(),
): Promise<ExportBackupResult> {
  const startedAt = Date.now();
  let cacheFilePath: string | null = null;

  try {
    const { fileName, json } = await buildBackupJson(nowMs);
    cacheFilePath = `${RNFS.CachesDirectoryPath}/${fileName}`;
    await RNFS.writeFile(cacheFilePath, json, 'utf8');

    const shareRes = await Share.open({
      title: 'Export Study Dojo backup',
      url: `file://${cacheFilePath}`,
      type: 'application/json',
      filename: fileName.replace(/\.json$/i, ''),
      failOnCancel: false,
    });

    if (shareRes && 'dismissedAction' in shareRes && shareRes.dismissedAction) {
      return { ok: false, cancelled: true };
    }

    lastExportAtSetting.set(nowMs);
    return {
      ok: true,
      fileName,
      durationMs: Date.now() - startedAt,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : undefined;
    showToast(formatBackupErrorMessage({ code: 'io_error', reason }), 'error');
    return { ok: false };
  } finally {
    await unlinkIfExists(cacheFilePath);
  }
}

/**
 * DEV-only helper that writes a backup JSON directly to the Android Download folder
 * for round-trip automated verification on an emulator.
 */
export async function exportBackupToDownloadsDev(
  nowMs: number = Date.now(),
): Promise<string> {
  if (typeof __DEV__ === 'undefined' || !__DEV__) {
    throw new Error('exportBackupToDownloadsDev is DEV-only');
  }
  const { fileName, json } = await buildBackupJson(nowMs);
  const targetPath = `${RNFS.DownloadDirectoryPath}/${fileName}`;
  await RNFS.writeFile(targetPath, json, 'utf8');
  lastExportAtSetting.set(nowMs);
  return targetPath;
}

/**
 * Picks a backup JSON file via the system document picker, validates it, prompts
 * for confirmation, and atomically restores all providers inside one DB transaction
 * before applying settings to MMKV.
 */
export async function importBackup(): Promise<ImportBackupResult> {
  if (focusController.getActive() !== null) {
    showToast(formatBackupErrorMessage({ code: 'active_session' }), 'error');
    return { ok: false };
  }

  let localCachePath: string | null = null;

  try {
    let pickedFiles;
    try {
      pickedFiles = await pick({
        type: ['application/json', 'text/plain', '*/*'],
        mode: 'open',
      });
    } catch (err) {
      if (isErrorWithCode(err) && err.code === errorCodes.OPERATION_CANCELED) {
        return { ok: false, cancelled: true };
      }
      throw err;
    }

    const picked = pickedFiles[0];
    if (!picked) {
      return { ok: false, cancelled: true };
    }

    const safeFileName = (picked.name ?? 'study-dojo-backup.json').replace(
      /[^a-zA-Z0-9._-]/g,
      '_',
    );
    const copyResults = await keepLocalCopy({
      files: [{ uri: picked.uri, fileName: safeFileName }],
      destination: 'cachesDirectory',
    });

    const copyResult = copyResults[0];
    if (!copyResult || copyResult.status !== 'success') {
      const reason =
        copyResult?.status === 'error' ? copyResult.copyError : undefined;
      showToast(formatBackupErrorMessage({ code: 'io_error', reason }), 'error');
      return { ok: false };
    }

    localCachePath = decodeURI(copyResult.localUri).replace(/^file:\/\//, '');

    const info = await RNFS.stat(localCachePath);
    if (info.size > MAX_BACKUP_BYTES) {
      showToast(formatBackupErrorMessage({ code: 'too_large' }), 'error');
      return { ok: false };
    }

    const text = await RNFS.readFile(localCachePath, 'utf8');
    await unlinkIfExists(localCachePath);
    localCachePath = null;

    const db = getDb();
    const latestMigration = await getLatestMigrationId(db);
    const maxSchemaVersion = latestMigration ?? migrations.length;
    const parsed = parseBackup(text, {
      maxSchemaVersion,
      validators: getBuiltInValidators(),
    });

    if (!parsed.ok) {
      showToast(formatBackupErrorMessage(parsed.error), 'error');
      return { ok: false };
    }

    const summary = summarize(parsed.value);
    const confirmed = await confirm({
      title: 'Import backup?',
      message: formatConfirmMessage(summary),
      confirmLabel: 'Import',
      cancelLabel: 'Cancel',
      destructive: true,
    });

    if (!confirmed) {
      return { ok: false, cancelled: true };
    }

    if (focusController.getActive() !== null) {
      showToast(formatBackupErrorMessage({ code: 'active_session' }), 'error');
      return { ok: false };
    }

    const startedAt = Date.now();
    const providers = getBackupProviders();

    try {
      await runBackupRestore({
        db,
        providers,
        data: parsed.value.data,
        injectMidImportError: getDevFailMidImport(),
        applyAfterCommit: () => {
          if (parsed.value.data.settings !== undefined) {
            applySettingsSnapshot(parsed.value.data.settings);
          }
        },
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : undefined;
      showToast(
        formatBackupErrorMessage({ code: 'import_failed', reason }),
        'error',
      );
      return { ok: false };
    }

    eventBus.emit('subjects/changed', {});
    eventBus.emit('cards/changed', { subjectId: null });
    eventBus.emit('backup/restored', {});

    showToast('Backup restored', 'success');
    navigateTo('home');

    return {
      ok: true,
      summary,
      durationMs: Date.now() - startedAt,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : undefined;
    showToast(formatBackupErrorMessage({ code: 'io_error', reason }), 'error');
    return { ok: false };
  } finally {
    await unlinkIfExists(localCachePath);
  }
}
