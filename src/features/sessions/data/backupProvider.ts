import { type Db, getDb } from '@/core/db';
import type { BackupProvider } from '@/core/registry/types';
import type { SessionMode, SessionRow } from '../logic/types';

export type SessionsValidationResult =
  | { ok: true; value: SessionRow[] }
  | { ok: false; reason: string };

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isSessionMode(value: unknown): value is SessionMode {
  return value === 'countdown' || value === 'stopwatch' || value === 'pomodoro';
}

/**
 * Validates and normalizes exported session rows.
 * Optional `knownSubjectIds` verifies non-null subject references upfront.
 */
export function validateSessionsBackup(
  data: unknown,
  knownSubjectIds?: ReadonlySet<string>,
): SessionsValidationResult {
  if (!Array.isArray(data)) {
    return { ok: false, reason: 'sessions payload must be an array' };
  }

  const seenIds = new Set<string>();
  const rows: SessionRow[] = [];

  for (let i = 0; i < data.length; i += 1) {
    const raw = data[i];
    if (!isPlainObject(raw)) {
      return { ok: false, reason: `sessions[${i}] must be an object` };
    }

    if (typeof raw.id !== 'string' || raw.id.trim().length === 0) {
      return { ok: false, reason: `sessions[${i}].id must be a non-empty string` };
    }
    if (seenIds.has(raw.id)) {
      return { ok: false, reason: `duplicate session id "${raw.id}"` };
    }
    seenIds.add(raw.id);

    let subjectId: string | null = null;
    if (raw.subject_id !== undefined && raw.subject_id !== null) {
      if (typeof raw.subject_id !== 'string' || raw.subject_id.trim().length === 0) {
        return {
          ok: false,
          reason: `sessions[${i}].subject_id must be null or a non-empty string`,
        };
      }
      if (knownSubjectIds && !knownSubjectIds.has(raw.subject_id)) {
        return {
          ok: false,
          reason: `sessions[${i}] references unknown subject "${raw.subject_id}"`,
        };
      }
      subjectId = raw.subject_id;
    }

    if (!isSessionMode(raw.mode)) {
      return { ok: false, reason: `sessions[${i}].mode is invalid` };
    }
    if (!isNonNegInt(raw.planned_secs)) {
      return {
        ok: false,
        reason: `sessions[${i}].planned_secs must be a non-negative integer`,
      };
    }
    if (!isNonNegInt(raw.focused_secs)) {
      return {
        ok: false,
        reason: `sessions[${i}].focused_secs must be a non-negative integer`,
      };
    }
    if (!isNonNegInt(raw.started_at)) {
      return {
        ok: false,
        reason: `sessions[${i}].started_at must be a non-negative integer`,
      };
    }
    if (!isNonNegInt(raw.ended_at) || raw.ended_at < raw.started_at) {
      return {
        ok: false,
        reason: `sessions[${i}].ended_at must be >= started_at`,
      };
    }
    if (typeof raw.day !== 'string' || !DAY_RE.test(raw.day)) {
      return {
        ok: false,
        reason: `sessions[${i}].day must be YYYY-MM-DD`,
      };
    }

    const finished =
      raw.finished === undefined ? 1 : raw.finished;
    if (finished !== 0 && finished !== 1) {
      return {
        ok: false,
        reason: `sessions[${i}].finished must be 0 or 1`,
      };
    }

    rows.push({
      id: raw.id,
      subject_id: subjectId,
      mode: raw.mode,
      planned_secs: raw.planned_secs,
      focused_secs: raw.focused_secs,
      started_at: raw.started_at,
      ended_at: raw.ended_at,
      day: raw.day,
      finished,
    });
  }

  return { ok: true, value: rows };
}

export const sessionsBackupProvider: BackupProvider = {
  id: 'sessions',
  order: 20,

  async export(): Promise<SessionRow[]> {
    return getDb().query<SessionRow>(
      `SELECT id, subject_id, mode, planned_secs, focused_secs, started_at, ended_at, day, finished
       FROM sessions
       ORDER BY started_at ASC, id ASC;`,
    );
  },

  async clear(db: Db): Promise<void> {
    await db.exec('DELETE FROM sessions;');
  },

  async import(data: unknown, db: Db): Promise<void> {
    const subjectRows = await db.query<{ id: string }>('SELECT id FROM subjects;');
    const knownSubjectIds = new Set(subjectRows.map(r => r.id));
    const validated = validateSessionsBackup(data, knownSubjectIds);
    if (!validated.ok) {
      throw new Error(`Invalid sessions backup data: ${validated.reason}`);
    }

    for (const row of validated.value) {
      await db.exec(
        `INSERT INTO sessions (
          id, subject_id, mode, planned_secs, focused_secs, started_at, ended_at, day, finished
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          row.id,
          row.subject_id,
          row.mode,
          row.planned_secs,
          row.focused_secs,
          row.started_at,
          row.ended_at,
          row.day,
          row.finished,
        ],
      );
    }
  },
};
