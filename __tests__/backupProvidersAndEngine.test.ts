import type { Db } from '@/core/db';
import type { BackupProvider } from '@/core/registry/types';
import { getJSON, listKeys, remove, setJSON } from '@/core/storage';
import {
  collectProviderExports,
  runBackupRestore,
} from '@/features/backup/data/backupEngine';
import { validateCardsBackup } from '@/features/cards/data/backupProvider';
import { validateSessionsBackup } from '@/features/sessions/data/backupProvider';
import {
  applySettingsSnapshot,
  exportSettingsSnapshot,
  validateSettingsBackup,
} from '@/features/settings/data/backupProvider';
import { validateSubjectsBackup } from '@/features/subjects/data/backupProvider';

type TableState = {
  subjects: Record<string, unknown>[];
  sessions: Record<string, unknown>[];
};

function createTransactionalFakeDb(initial: TableState): {
  db: Db;
  getState: () => TableState;
} {
  let state: TableState = {
    subjects: [...initial.subjects],
    sessions: [...initial.sessions],
  };

  const makeHandle = (working: TableState): Db => ({
    async exec(sql: string, params: unknown[] = []) {
      const normalized = sql.trim().toLowerCase();
      if (normalized.startsWith('delete from subjects')) {
        working.subjects = [];
      } else if (normalized.startsWith('delete from sessions')) {
        working.sessions = [];
      } else if (normalized.startsWith('insert into subjects')) {
        working.subjects.push({ id: params[0], name: params[1] });
      } else if (normalized.startsWith('insert into sessions')) {
        working.sessions.push({ id: params[0], subject_id: params[1] });
      }
    },
    async query<T>(sql: string): Promise<T[]> {
      if (sql.toLowerCase().includes('from subjects')) {
        return working.subjects as unknown as T[];
      }
      return [] as T[];
    },
    async queryOne<T>(): Promise<T | null> {
      return null;
    },
    async transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
      const snapshot: TableState = {
        subjects: [...state.subjects],
        sessions: [...state.sessions],
      };
      try {
        const res = await fn(makeHandle(snapshot));
        state = snapshot;
        return res;
      } catch (err) {
        // Discards snapshot, leaving committed state untouched
        throw err;
      }
    },
  });

  return {
    db: makeHandle(state),
    getState: () => state,
  };
}

describe('backup providers validation', () => {
  it('validates subjects (missing fields, wrong types, negative numbers, duplicate ids)', () => {
    expect(validateSubjectsBackup('not-array').ok).toBe(false);
    expect(validateSubjectsBackup([{ id: 's1', name: 'Maths' }]).ok).toBe(false);
    expect(
      validateSubjectsBackup([
        { id: 's1', name: 'Maths', color: '#fff', sort_order: -1, created_at: 10 },
      ]).ok,
    ).toBe(false);
    expect(
      validateSubjectsBackup([
        { id: 's1', name: 'Maths', color: '#fff', sort_order: 0, created_at: 10 },
        { id: 's1', name: 'Physics', color: '#000', sort_order: 1, created_at: 11 },
      ]).ok,
    ).toBe(false);
    expect(
      validateSubjectsBackup([
        { id: 's1', name: 'Maths', color: '#fff', created_at: 10 },
      ]),
    ).toEqual({
      ok: true,
      value: [{ id: 's1', name: 'Maths', color: '#fff', sort_order: 0, created_at: 10 }],
    });
  });

  it('validates sessions (missing fields, negative durations, bad mode, duplicate ids)', () => {
    const known = new Set(['s1']);
    expect(validateSessionsBackup(null).ok).toBe(false);
    expect(
      validateSessionsBackup(
        [
          {
            id: 'sess1',
            subject_id: 's1',
            mode: 'invalid_mode',
            planned_secs: 60,
            focused_secs: 60,
            started_at: 100,
            ended_at: 200,
            day: '2026-12-01',
            finished: 1,
          },
        ],
        known,
      ).ok,
    ).toBe(false);
    expect(
      validateSessionsBackup(
        [
          {
            id: 'sess1',
            subject_id: null,
            mode: 'countdown',
            planned_secs: -10,
            focused_secs: 60,
            started_at: 100,
            ended_at: 200,
            day: '2026-12-01',
            finished: 1,
          },
        ],
        known,
      ).ok,
    ).toBe(false);
    expect(
      validateSessionsBackup(
        [
          {
            id: 'sess1',
            subject_id: null,
            mode: 'countdown',
            planned_secs: 60,
            focused_secs: 60,
            started_at: 100,
            ended_at: 200,
            day: '2026-12-01',
            finished: 1,
          },
          {
            id: 'sess1',
            subject_id: null,
            mode: 'countdown',
            planned_secs: 60,
            focused_secs: 60,
            started_at: 100,
            ended_at: 200,
            day: '2026-12-01',
            finished: 1,
          },
        ],
        known,
      ).ok,
    ).toBe(false);
  });

  it('validates cards and reviews (missing fields, unknown rating, missing subject, duplicate ids)', () => {
    const known = new Set(['s1']);
    expect(validateCardsBackup('bad', known).ok).toBe(false);
    expect(
      validateCardsBackup(
        {
          cards: [{ id: 'c1', subject_id: 's1', front: 'Q' }],
          reviews: [],
        },
        known,
      ).ok,
    ).toBe(false);
    expect(
      validateCardsBackup(
        {
          cards: [
            {
              id: 'c1',
              subject_id: 'missing',
              front: 'Q',
              back: 'A',
              due_at: 1000,
              created_at: 1000,
              updated_at: 1000,
            },
          ],
          reviews: [],
        },
        known,
      ).ok,
    ).toBe(false);
    expect(
      validateCardsBackup(
        {
          cards: [
            {
              id: 'c1',
              subject_id: 's1',
              front: 'Q',
              back: 'A',
              lapses: -1,
              due_at: 1000,
              created_at: 1000,
              updated_at: 1000,
            },
          ],
          reviews: [],
        },
        known,
      ).ok,
    ).toBe(false);
    expect(
      validateCardsBackup(
        {
          cards: [
            {
              id: 'c1',
              subject_id: 's1',
              front: 'Q',
              back: 'A',
              due_at: 1000,
              created_at: 1000,
              updated_at: 1000,
            },
          ],
          reviews: [
            {
              id: 'r1',
              card_id: 'c1',
              rating: 'perfect',
              reviewed_at: 1100,
              interval_before: 0,
              interval_after: 1,
            },
          ],
        },
        known,
      ).ok,
    ).toBe(false);
    expect(
      validateCardsBackup(
        {
          cards: [
            {
              id: 'c1',
              subject_id: 's1',
              front: 'Q',
              back: 'A',
              due_at: 1000,
              created_at: 1000,
              updated_at: 1000,
            },
            {
              id: 'c1',
              subject_id: 's1',
              front: 'Q2',
              back: 'A2',
              due_at: 1000,
              created_at: 1000,
              updated_at: 1000,
            },
          ],
          reviews: [],
        },
        known,
      ).ok,
    ).toBe(false);
  });

  it('settings provider excludes focus.activeState on export and apply', () => {
    for (const k of listKeys()) {
      remove(k);
    }
    setJSON('settings.dailyGoalMin', 90);
    setJSON('onboarding.done', true);
    setJSON('prefs.themeMode', 'light');
    setJSON('focus.activeState', { sessionId: 'active-1', status: 'running' });

    const exported = exportSettingsSnapshot();
    expect(exported['settings.dailyGoalMin']).toBe(90);
    expect(exported['onboarding.done']).toBe(true);
    expect(exported['prefs.themeMode']).toBe('light');
    expect(exported['focus.activeState']).toBeUndefined();

    expect(
      validateSettingsBackup({ 'settings.dailyGoalMin': -5 }).ok,
    ).toBe(false);
    expect(validateSettingsBackup({ 'prefs.themeMode': 'neon' }).ok).toBe(false);

    applySettingsSnapshot({
      'settings.dailyGoalMin': 180,
      'focus.activeState': { sessionId: 'evil-overwrite' },
    });
    expect(getJSON('settings.dailyGoalMin')).toBe(180);
    expect(getJSON('focus.activeState')).toEqual({
      sessionId: 'active-1',
      status: 'running',
    });
  });
});

describe('backupEngine transaction ordering & rollback', () => {
  it('clears in reverse order and imports in ascending order inside one transaction', async () => {
    const trace: string[] = [];
    const { db } = createTransactionalFakeDb({ subjects: [], sessions: [] });

    const makeProvider = (id: string, order: number): BackupProvider => ({
      id,
      order,
      export: async () => ({ exported: id }),
      clear: async () => {
        trace.push(`clear:${id}`);
      },
      import: async () => {
        trace.push(`import:${id}`);
      },
    });

    const providers = [
      makeProvider('settings', 40),
      makeProvider('subjects', 10),
      makeProvider('cards', 30),
      makeProvider('sessions', 20),
    ];

    const exported = await collectProviderExports(providers);
    expect(Object.keys(exported)).toEqual([
      'subjects',
      'sessions',
      'cards',
      'settings',
    ]);

    let appliedAfterCommit = false;
    await runBackupRestore({
      db,
      providers,
      data: exported,
      applyAfterCommit: () => {
        trace.push('apply:mmkv');
        appliedAfterCommit = true;
      },
    });

    expect(appliedAfterCommit).toBe(true);
    expect(trace).toEqual([
      'clear:settings',
      'clear:cards',
      'clear:sessions',
      'clear:subjects',
      'import:subjects',
      'import:sessions',
      'import:cards',
      'import:settings',
      'apply:mmkv',
    ]);
  });

  it('rolls back database and leaves MMKV untouched if a provider throws mid-import', async () => {
    for (const k of listKeys()) {
      remove(k);
    }
    setJSON('settings.dailyGoalMin', 120);

    const { db, getState } = createTransactionalFakeDb({
      subjects: [{ id: 'orig_s1', name: 'Original' }],
      sessions: [{ id: 'orig_sess1', subject_id: 'orig_s1' }],
    });

    const providers: BackupProvider[] = [
      {
        id: 'subjects',
        order: 10,
        export: async () => [],
        clear: async tx => {
          await tx.exec('DELETE FROM subjects;');
        },
        import: async (data, tx) => {
          for (const row of data as { id: string; name: string }[]) {
            await tx.exec('INSERT INTO subjects VALUES (?, ?);', [
              row.id,
              row.name,
            ]);
          }
        },
      },
      {
        id: 'sessions',
        order: 20,
        export: async () => [],
        clear: async tx => {
          await tx.exec('DELETE FROM sessions;');
        },
        import: async () => {
          throw new Error('Simulated failure in sessions import');
        },
      },
    ];

    let mmkvTouched = false;
    await expect(
      runBackupRestore({
        db,
        providers,
        data: {
          subjects: [{ id: 'new_s1', name: 'Replaced' }],
          sessions: [{ id: 'new_sess1' }],
        },
        applyAfterCommit: () => {
          mmkvTouched = true;
          setJSON('settings.dailyGoalMin', 300);
        },
      }),
    ).rejects.toThrow('Simulated failure in sessions import');

    expect(mmkvTouched).toBe(false);
    expect(getJSON('settings.dailyGoalMin')).toBe(120);
    expect(getState()).toEqual({
      subjects: [{ id: 'orig_s1', name: 'Original' }],
      sessions: [{ id: 'orig_sess1', subject_id: 'orig_s1' }],
    });
  });
});
