import dayjs from 'dayjs';
import { toDay } from '@/core/time';

export const BACKUP_APP_ID = 'study-dojo' as const;
export const BACKUP_FORMAT_VERSION = 1 as const;
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;
export const DEFAULT_SCHEMA_VERSION = 5;

export interface BackupEnvelope {
  app: typeof BACKUP_APP_ID;
  format: typeof BACKUP_FORMAT_VERSION;
  schemaVersion: number;
  exportedAt: number;
  data: Record<string, unknown>;
}

export type ParseBackupErrorCode =
  | 'not_json'
  | 'wrong_app'
  | 'unsupported_format'
  | 'newer_schema'
  | 'invalid_data'
  | 'too_large';

export interface ParseBackupError {
  code: ParseBackupErrorCode;
  providerId?: string;
  reason?: string;
}

export type ParseBackupResult =
  | { ok: true; value: BackupEnvelope }
  | { ok: false; error: ParseBackupError };

export type BackupValidatorFn = (
  sectionData: unknown,
  allData: Record<string, unknown>,
  schemaVersion: number,
) => { ok: true } | { ok: false; reason: string };

export interface ParseBackupOptions {
  maxSchemaVersion?: number;
  validators?: Record<string, BackupValidatorFn>;
}

export interface BackupSummary {
  subjects: number;
  cards: number;
  reviews: number;
  sessions: number;
}

export type BackupUiErrorCode =
  | ParseBackupErrorCode
  | 'active_session'
  | 'io_error'
  | 'import_failed';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Pure UTF-8 byte length calculation without relying on Node Buffer or TextEncoder globals.
 */
export function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      // Surrogate pair encodes a 4-byte UTF-8 character
      i += 1;
      bytes += 4;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

/**
 * Wraps collected provider exports in the versioned Study Dojo backup JSON envelope.
 */
export function buildBackup(
  providersData: Record<string, unknown>,
  schemaVersion: number,
  now: number,
): BackupEnvelope {
  return {
    app: BACKUP_APP_ID,
    format: BACKUP_FORMAT_VERSION,
    schemaVersion,
    exportedAt: now,
    data: { ...providersData },
  };
}

/**
 * Parses and validates raw backup JSON text against size, envelope, schema, and provider rules.
 */
export function parseBackup(
  text: string,
  options: ParseBackupOptions = {},
): ParseBackupResult {
  if (typeof text !== 'string') {
    return { ok: false, error: { code: 'not_json' } };
  }

  if (utf8ByteLength(text) > MAX_BACKUP_BYTES) {
    return { ok: false, error: { code: 'too_large' } };
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(text);
  } catch {
    return { ok: false, error: { code: 'not_json' } };
  }

  if (!isPlainObject(parsedRaw)) {
    return { ok: false, error: { code: 'not_json' } };
  }

  if (parsedRaw.app !== BACKUP_APP_ID) {
    return { ok: false, error: { code: 'wrong_app' } };
  }

  if (parsedRaw.format !== BACKUP_FORMAT_VERSION) {
    return { ok: false, error: { code: 'unsupported_format' } };
  }

  const maxSchema = options.maxSchemaVersion ?? DEFAULT_SCHEMA_VERSION;
  if (
    typeof parsedRaw.schemaVersion !== 'number' ||
    !Number.isInteger(parsedRaw.schemaVersion) ||
    parsedRaw.schemaVersion < 1
  ) {
    return {
      ok: false,
      error: {
        code: 'invalid_data',
        reason: 'schemaVersion must be a positive integer',
      },
    };
  }

  if (parsedRaw.schemaVersion > maxSchema) {
    return { ok: false, error: { code: 'newer_schema' } };
  }

  if (
    typeof parsedRaw.exportedAt !== 'number' ||
    !Number.isFinite(parsedRaw.exportedAt) ||
    parsedRaw.exportedAt < 0
  ) {
    return {
      ok: false,
      error: {
        code: 'invalid_data',
        reason: 'exportedAt must be a non-negative timestamp',
      },
    };
  }

  if (!isPlainObject(parsedRaw.data)) {
    return {
      ok: false,
      error: {
        code: 'invalid_data',
        reason: 'data must be an object',
      },
    };
  }

  const normalizedData: Record<string, unknown> = { ...parsedRaw.data };
  const schemaVersion = parsedRaw.schemaVersion;

  // Fill defaults for sections that did not exist in older schema versions.
  if (schemaVersion < 2 && normalizedData.subjects === undefined) {
    normalizedData.subjects = [];
  }
  if (schemaVersion < 3 && normalizedData.sessions === undefined) {
    normalizedData.sessions = [];
  }
  if (schemaVersion < 4 && normalizedData.cards === undefined) {
    normalizedData.cards = { cards: [], reviews: [] };
  }

  if (options.validators) {
    for (const [providerId, validator] of Object.entries(options.validators)) {
      const result = validator(
        normalizedData[providerId],
        normalizedData,
        schemaVersion,
      );
      if (!result.ok) {
        return {
          ok: false,
          error: {
            code: 'invalid_data',
            providerId,
            reason: result.reason,
          },
        };
      }
    }
  }

  return {
    ok: true,
    value: {
      app: BACKUP_APP_ID,
      format: BACKUP_FORMAT_VERSION,
      schemaVersion,
      exportedAt: parsedRaw.exportedAt,
      data: normalizedData,
    },
  };
}

/**
 * Counts top-level domain items in a parsed backup for the confirmation prompt.
 */
export function summarize(parsed: BackupEnvelope): BackupSummary {
  const subjectsCount = Array.isArray(parsed.data.subjects)
    ? parsed.data.subjects.length
    : 0;
  const sessionsCount = Array.isArray(parsed.data.sessions)
    ? parsed.data.sessions.length
    : 0;
  const cardsPayload = isPlainObject(parsed.data.cards)
    ? parsed.data.cards
    : null;
  const cardsCount =
    cardsPayload && Array.isArray(cardsPayload.cards)
      ? cardsPayload.cards.length
      : 0;
  const reviewsCount =
    cardsPayload && Array.isArray(cardsPayload.reviews)
      ? cardsPayload.reviews.length
      : 0;

  return {
    subjects: subjectsCount,
    cards: cardsCount,
    reviews: reviewsCount,
    sessions: sessionsCount,
  };
}

/**
 * Formats the confirmation prompt shown before wiping and restoring data.
 */
export function formatConfirmMessage(summary: BackupSummary): string {
  return `Replace ALL data on this phone with this backup? ${summary.subjects} subjects, ${summary.cards} cards, ${summary.sessions} sessions. This cannot be undone.`;
}

/**
 * Formats the backup export filename using local date YYYY-MM-DD.
 */
export function formatBackupFileName(nowMs: number): string {
  return `study-dojo-backup-${toDay(nowMs)}.json`;
}

/**
 * Formats the Settings row caption showing the last export date or "Never".
 */
export function formatLastBackupCaption(lastExportAt: number | null): string {
  if (
    lastExportAt === null ||
    typeof lastExportAt !== 'number' ||
    !Number.isFinite(lastExportAt) ||
    lastExportAt <= 0
  ) {
    return 'Never';
  }
  return `Last backup: ${dayjs(lastExportAt).format('D MMM YYYY')}`;
}

/**
 * Maps backup errors to clear user-facing Toast messages.
 */
export function formatBackupErrorMessage(error: {
  code: BackupUiErrorCode;
  providerId?: string;
  reason?: string;
}): string {
  switch (error.code) {
    case 'not_json':
      return 'Could not read backup: selected file is not valid JSON.';
    case 'wrong_app':
      return 'This file is not a Study Dojo backup.';
    case 'unsupported_format':
      return 'This backup format version is not supported.';
    case 'newer_schema':
      return 'This backup was created by a newer version of Study Dojo. Please update the app first.';
    case 'too_large':
      return 'Backup file is too large (maximum 20 MB).';
    case 'invalid_data':
      return error.providerId
        ? `Backup contains invalid "${error.providerId}" data${error.reason ? `: ${error.reason}` : '.'}`
        : `Backup contains invalid data${error.reason ? `: ${error.reason}` : '.'}`;
    case 'active_session':
      return 'Finish or stop your active focus session before importing a backup.';
    case 'io_error':
      return error.reason
        ? `File access failed: ${error.reason}`
        : 'Could not read or write the backup file.';
    case 'import_failed':
      return error.reason
        ? `Import failed (no changes made): ${error.reason}`
        : 'Import failed. Existing data was not changed.';
  }
}
