import {
  BACKUP_APP_ID,
  BACKUP_FORMAT_VERSION,
  buildBackup,
  formatBackupErrorMessage,
  formatBackupFileName,
  formatConfirmMessage,
  formatLastBackupCaption,
  MAX_BACKUP_BYTES,
  parseBackup,
  summarize,
  utf8ByteLength,
} from '@/features/backup/logic/backupFormat';
import { validateCardsBackup } from '@/features/cards/data/backupProvider';
import { validateSessionsBackup } from '@/features/sessions/data/backupProvider';
import { validateSettingsBackup } from '@/features/settings/data/backupProvider';
import { validateSubjectsBackup } from '@/features/subjects/data/backupProvider';

describe('backupFormat logic', () => {
  const sampleData = {
    subjects: [
      { id: 's1', name: 'Maths', color: '#3A6FF7', sort_order: 0, created_at: 1000 },
    ],
    sessions: [
      {
        id: 'sess1',
        subject_id: 's1',
        mode: 'countdown',
        planned_secs: 1500,
        focused_secs: 1500,
        started_at: 1000,
        ended_at: 1501000,
        day: '2026-12-01',
        finished: 1,
      },
    ],
    cards: {
      cards: [
        {
          id: 'c1',
          subject_id: 's1',
          front: 'Q1',
          back: 'A1',
          ease: 2.5,
          interval_days: 1,
          reps: 1,
          lapses: 0,
          due_at: 2000,
          introduced_at: 1500,
          last_reviewed_at: 1500,
          created_at: 1000,
          updated_at: 1500,
        },
      ],
      reviews: [
        {
          id: 'r1',
          card_id: 'c1',
          rating: 'easy',
          reviewed_at: 1500,
          interval_before: 0,
          interval_after: 1,
        },
      ],
    },
    settings: {
      'settings.dailyGoalMin': 120,
      'prefs.themeMode': 'dark',
    },
  };

  const fullValidators = {
    subjects: (d: unknown) => {
      const r = validateSubjectsBackup(d);
      return r.ok ? { ok: true as const } : { ok: false as const, reason: r.reason };
    },
    sessions: (d: unknown, all: Record<string, unknown>) => {
      const ids = new Set(
        Array.isArray(all.subjects)
          ? (all.subjects as { id: string }[]).map(s => s.id)
          : [],
      );
      const r = validateSessionsBackup(d, ids);
      return r.ok ? { ok: true as const } : { ok: false as const, reason: r.reason };
    },
    cards: (d: unknown, all: Record<string, unknown>) => {
      const ids = new Set(
        Array.isArray(all.subjects)
          ? (all.subjects as { id: string }[]).map(s => s.id)
          : [],
      );
      const r = validateCardsBackup(d, ids);
      return r.ok ? { ok: true as const } : { ok: false as const, reason: r.reason };
    },
    settings: (d: unknown) => {
      const r = validateSettingsBackup(d);
      return r.ok ? { ok: true as const } : { ok: false as const, reason: r.reason };
    },
  };

  it('builds and parses a valid backup envelope', () => {
    const env = buildBackup(sampleData, 5, 1796544000000);
    expect(env).toEqual({
      app: BACKUP_APP_ID,
      format: BACKUP_FORMAT_VERSION,
      schemaVersion: 5,
      exportedAt: 1796544000000,
      data: sampleData,
    });

    const parsed = parseBackup(JSON.stringify(env), {
      maxSchemaVersion: 5,
      validators: fullValidators,
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      const summary = summarize(parsed.value);
      expect(summary).toEqual({ subjects: 1, cards: 1, reviews: 1, sessions: 1 });
      expect(formatConfirmMessage(summary)).toBe(
        'Replace ALL data on this phone with this backup? 1 subjects, 1 cards, 1 sessions. This cannot be undone.',
      );
    }
  });

  it('rejects invalid syntax or non-object JSON with not_json', () => {
    expect(parseBackup('{bad json')).toEqual({
      ok: false,
      error: { code: 'not_json' },
    });
    expect(parseBackup('[]')).toEqual({
      ok: false,
      error: { code: 'not_json' },
    });
    expect(parseBackup('"hello"')).toEqual({
      ok: false,
      error: { code: 'not_json' },
    });
  });

  it('rejects wrong app identifier with wrong_app', () => {
    const raw = JSON.stringify({
      app: 'other-app',
      format: 1,
      schemaVersion: 5,
      exportedAt: 1000,
      data: {},
    });
    expect(parseBackup(raw)).toEqual({
      ok: false,
      error: { code: 'wrong_app' },
    });
  });

  it('rejects unsupported format version with unsupported_format', () => {
    const raw = JSON.stringify({
      app: 'study-dojo',
      format: 2,
      schemaVersion: 5,
      exportedAt: 1000,
      data: {},
    });
    expect(parseBackup(raw)).toEqual({
      ok: false,
      error: { code: 'unsupported_format' },
    });
  });

  it('rejects schemaVersion higher than maxSchemaVersion with newer_schema', () => {
    const env = buildBackup(sampleData, 999, 1000);
    expect(
      parseBackup(JSON.stringify(env), { maxSchemaVersion: 5 }),
    ).toEqual({
      ok: false,
      error: { code: 'newer_schema' },
    });
  });

  it('rejects payloads exceeding 20 MB with too_large', () => {
    const hugeText = 'a'.repeat(MAX_BACKUP_BYTES + 1);
    expect(utf8ByteLength(hugeText)).toBeGreaterThan(MAX_BACKUP_BYTES);
    expect(parseBackup(hugeText)).toEqual({
      ok: false,
      error: { code: 'too_large' },
    });
  });

  it('rejects provider validation failures with invalid_data and providerId', () => {
    const badCards = {
      ...sampleData,
      cards: {
        cards: [
          {
            id: 'c1',
            subject_id: 'missing_subject',
            front: 'Q',
            back: 'A',
            due_at: 1000,
            created_at: 1000,
            updated_at: 1000,
          },
        ],
        reviews: [],
      },
    };
    const env = buildBackup(badCards, 5, 1000);
    const res = parseBackup(JSON.stringify(env), {
      maxSchemaVersion: 5,
      validators: fullValidators,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('invalid_data');
      expect(res.error.providerId).toBe('cards');
    }
  });

  it('accepts older schemaVersion backups and fills missing optional defaults', () => {
    const olderEnv = {
      app: 'study-dojo',
      format: 1,
      schemaVersion: 3,
      exportedAt: 1000,
      data: {
        subjects: [{ id: 's1', name: 'Physics', color: '#FF4B3E', created_at: 100 }],
        sessions: [],
        settings: {},
      },
    };
    const res = parseBackup(JSON.stringify(olderEnv), {
      maxSchemaVersion: 5,
      validators: fullValidators,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(summarize(res.value)).toEqual({
        subjects: 1,
        cards: 0,
        reviews: 0,
        sessions: 0,
      });
    }
  });

  it('formats filenames, captions, and error messages', () => {
    const march12 = new Date(2027, 2, 12, 10, 0, 0).getTime();
    expect(formatBackupFileName(march12)).toBe('study-dojo-backup-2027-03-12.json');
    expect(formatLastBackupCaption(null)).toBe('Never');
    expect(formatLastBackupCaption(march12)).toBe('Last backup: 12 Mar 2027');
    expect(formatBackupErrorMessage({ code: 'not_json' })).toContain('JSON');
    expect(formatBackupErrorMessage({ code: 'wrong_app' })).toContain('Study Dojo');
    expect(formatBackupErrorMessage({ code: 'unsupported_format' })).toContain('format');
    expect(formatBackupErrorMessage({ code: 'newer_schema' })).toContain('newer version');
    expect(formatBackupErrorMessage({ code: 'too_large' })).toContain('20 MB');
    expect(
      formatBackupErrorMessage({ code: 'invalid_data', providerId: 'cards', reason: 'bad' }),
    ).toContain('cards');
    expect(formatBackupErrorMessage({ code: 'active_session' })).toContain('active focus session');
  });
});
