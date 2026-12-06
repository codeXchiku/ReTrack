import { type Db, getDb } from '@/core/db';
import type { BackupProvider } from '@/core/registry/types';
import type { Subject } from './subjectsRepo';

export type SubjectsValidationResult =
  | { ok: true; value: Subject[] }
  | { ok: false; reason: string };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/**
 * Validates and normalizes the exported rows for the subjects provider.
 * Missing optional fields receive their schema defaults.
 */
export function validateSubjectsBackup(
  data: unknown,
): SubjectsValidationResult {
  if (!Array.isArray(data)) {
    return { ok: false, reason: 'subjects payload must be an array' };
  }

  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const rows: Subject[] = [];

  for (let i = 0; i < data.length; i += 1) {
    const raw = data[i];
    if (!isPlainObject(raw)) {
      return { ok: false, reason: `subjects[${i}] must be an object` };
    }

    if (typeof raw.id !== 'string' || raw.id.trim().length === 0) {
      return { ok: false, reason: `subjects[${i}].id must be a non-empty string` };
    }
    if (seenIds.has(raw.id)) {
      return { ok: false, reason: `duplicate subject id "${raw.id}"` };
    }
    seenIds.add(raw.id);

    if (typeof raw.name !== 'string' || raw.name.trim().length === 0) {
      return {
        ok: false,
        reason: `subjects[${i}].name must be a non-empty string`,
      };
    }
    const trimmedName = raw.name.trim();
    const lowerName = trimmedName.toLowerCase();
    if (seenNames.has(lowerName)) {
      return { ok: false, reason: `duplicate subject name "${trimmedName}"` };
    }
    seenNames.add(lowerName);

    if (typeof raw.color !== 'string' || raw.color.trim().length === 0) {
      return {
        ok: false,
        reason: `subjects[${i}].color must be a non-empty string`,
      };
    }

    const sortOrder = raw.sort_order === undefined ? 0 : raw.sort_order;
    if (!isNonNegInt(sortOrder)) {
      return {
        ok: false,
        reason: `subjects[${i}].sort_order must be a non-negative integer`,
      };
    }

    if (!isNonNegInt(raw.created_at)) {
      return {
        ok: false,
        reason: `subjects[${i}].created_at must be a non-negative integer`,
      };
    }

    rows.push({
      id: raw.id,
      name: trimmedName,
      color: raw.color.trim(),
      sort_order: sortOrder,
      created_at: raw.created_at,
    });
  }

  return { ok: true, value: rows };
}

export const subjectsBackupProvider: BackupProvider = {
  id: 'subjects',
  order: 10,

  async export(): Promise<Subject[]> {
    return getDb().query<Subject>(
      'SELECT id, name, color, sort_order, created_at FROM subjects ORDER BY sort_order ASC, created_at ASC;',
    );
  },

  async clear(db: Db): Promise<void> {
    await db.exec('DELETE FROM subjects;');
  },

  async import(data: unknown, db: Db): Promise<void> {
    const validated = validateSubjectsBackup(data);
    if (!validated.ok) {
      throw new Error(`Invalid subjects backup data: ${validated.reason}`);
    }

    for (const row of validated.value) {
      await db.exec(
        'INSERT INTO subjects (id, name, color, sort_order, created_at) VALUES (?, ?, ?, ?, ?);',
        [row.id, row.name, row.color, row.sort_order, row.created_at],
      );
    }
  },
};
