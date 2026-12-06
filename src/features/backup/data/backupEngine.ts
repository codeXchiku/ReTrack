import type { Db } from '@/core/db';
import type { BackupProvider } from '@/core/registry/types';

/**
 * Collects exports from all registered providers sorted by ascending `order`.
 */
export async function collectProviderExports(
  providers: readonly BackupProvider[],
): Promise<Record<string, unknown>> {
  const ordered = [...providers].sort((a, b) => a.order - b.order);
  const out: Record<string, unknown> = {};

  for (const provider of ordered) {
    out[provider.id] = await provider.export();
  }

  return out;
}

export interface RunBackupRestoreParams {
  db: Db;
  providers: readonly BackupProvider[];
  data: Record<string, unknown>;
  applyAfterCommit?: () => void;
  injectMidImportError?: boolean;
}

/**
 * Runs provider `clear` (in reverse order) and `import` (in forward order) inside
 * ONE database transaction. On any failure, rolls back the transaction without
 * calling `applyAfterCommit`, keeping both SQLite and MMKV untouched.
 */
export async function runBackupRestore({
  db,
  providers,
  data,
  applyAfterCommit,
  injectMidImportError = false,
}: RunBackupRestoreParams): Promise<void> {
  const forward = [...providers].sort((a, b) => a.order - b.order);
  const reverse = [...forward].reverse();

  await db.transaction(async tx => {
    for (const provider of reverse) {
      await provider.clear(tx);
    }

    for (let i = 0; i < forward.length; i += 1) {
      const provider = forward[i]!;
      const sectionData = data[provider.id];
      if (sectionData === undefined) {
        continue;
      }
      await provider.import(sectionData, tx);

      if (injectMidImportError && i === 0) {
        throw new Error('Injected mid-import failure for testing');
      }
    }
  });

  if (applyAfterCommit) {
    applyAfterCommit();
  }
}
