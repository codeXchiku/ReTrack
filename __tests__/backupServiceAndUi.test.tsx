import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import Share from 'react-native-share';
import RNFS from 'react-native-fs';
import {
  errorCodes,
  keepLocalCopy,
  pick,
} from '@react-native-documents/picker';
import { ThemeProvider } from '@/core/theme';
import { eventBus } from '@/core/events';
import { setDb, type Db } from '@/core/db';
import { clearRegistry, registerFeatures } from '@/core/registry';
import { getJSON, listKeys, remove, setJSON } from '@/core/storage';
import * as dialogManager from '@/core/ui/dialog/dialogManager';
import * as toastManager from '@/core/ui/toast/toastManager';
import * as navRef from '@/core/navigation/ref';
import { focusController } from '@/features/focus';
import { manifest as subjectsManifest } from '@/features/subjects/feature';
import { manifest as sessionsManifest } from '@/features/sessions/feature';
import { manifest as cardsManifest } from '@/features/cards/feature';
import { manifest as settingsManifest } from '@/features/settings/feature';
import { manifest as backupManifest } from '@/features/backup/feature';
import {
  BackupSection,
  exportBackup,
  importBackup,
  lastExportAtSetting,
} from '@/features/backup';

function createSqliteLikeFakeDb(): {
  db: Db;
  subjects: Record<string, unknown>[];
  sessions: Record<string, unknown>[];
  cards: Record<string, unknown>[];
  reviews: Record<string, unknown>[];
} {
  let subjects: Record<string, unknown>[] = [
    { id: 's1', name: 'Maths', color: '#3A6FF7', sort_order: 0, created_at: 1000 },
  ];
  let sessions: Record<string, unknown>[] = [];
  let cards: Record<string, unknown>[] = [];
  let reviews: Record<string, unknown>[] = [];

  const db: Db = {
    async exec(sql: string, params: unknown[] = []) {
      const s = sql.trim().toLowerCase();
      if (s.startsWith('delete from subjects')) subjects = [];
      else if (s.startsWith('delete from sessions')) sessions = [];
      else if (s.startsWith('delete from cards')) cards = [];
      else if (s.startsWith('delete from reviews')) reviews = [];
      else if (s.startsWith('insert into subjects')) {
        subjects.push({
          id: params[0],
          name: params[1],
          color: params[2],
          sort_order: params[3],
          created_at: params[4],
        });
      } else if (s.startsWith('insert into sessions')) {
        sessions.push({ id: params[0], subject_id: params[1] });
      } else if (s.startsWith('insert into cards')) {
        cards.push({ id: params[0], subject_id: params[1], due_at: params[8] });
      } else if (s.startsWith('insert into reviews')) {
        reviews.push({ id: params[0], card_id: params[1] });
      }
    },
    async query<T>(sql: string): Promise<T[]> {
      const s = sql.toLowerCase();
      if (s.includes('from subjects')) return subjects as unknown as T[];
      if (s.includes('from sessions')) return sessions as unknown as T[];
      if (s.includes('from cards')) return cards as unknown as T[];
      if (s.includes('from reviews')) return reviews as unknown as T[];
      return [] as T[];
    },
    async queryOne<T>(sql: string): Promise<T | null> {
      if (sql.includes('MAX(id)')) {
        return { maxId: 5 } as unknown as T;
      }
      return null;
    },
    async transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
      const snap = {
        subjects: [...subjects],
        sessions: [...sessions],
        cards: [...cards],
        reviews: [...reviews],
      };
      try {
        return await fn(db);
      } catch (err) {
        subjects = snap.subjects;
        sessions = snap.sessions;
        cards = snap.cards;
        reviews = snap.reviews;
        throw err;
      }
    },
  };

  return {
    db,
    get subjects() {
      return subjects;
    },
    get sessions() {
      return sessions;
    },
    get cards() {
      return cards;
    },
    get reviews() {
      return reviews;
    },
  };
}

describe('backupService & BackupSection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    focusController._resetForTest();
    clearRegistry();
    registerFeatures([
      subjectsManifest,
      sessionsManifest,
      cardsManifest,
      settingsManifest,
      backupManifest,
    ]);
    for (const k of listKeys()) {
      remove(k);
    }
    lastExportAtSetting.reset();
  });

  it('exportBackup writes JSON to cache, opens Share, saves lastExportAt, and cleans cache', async () => {
    const fake = createSqliteLikeFakeDb();
    setDb(fake.db);
    setJSON('settings.dailyGoalMin', 90);

    const nowMs = new Date(2027, 2, 12, 9, 0, 0).getTime();
    const res = await exportBackup(nowMs);

    expect(res.ok).toBe(true);
    expect(res.fileName).toBe('study-dojo-backup-2027-03-12.json');
    expect(RNFS.writeFile).toHaveBeenCalledWith(
      '/mock/cache/study-dojo-backup-2027-03-12.json',
      expect.stringContaining('"app":"study-dojo"'),
      'utf8',
    );
    expect(Share.open).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'file:///mock/cache/study-dojo-backup-2027-03-12.json',
        type: 'application/json',
      }),
    );
    expect(lastExportAtSetting.get()).toBe(nowMs);
    expect(RNFS.unlink).toHaveBeenCalledWith(
      '/mock/cache/study-dojo-backup-2027-03-12.json',
    );
  });

  it('importBackup refuses when focus session is active', async () => {
    const fake = createSqliteLikeFakeDb();
    setDb(fake.db);
    focusController.start({
      mode: 'countdown',
      subjectId: null,
      focusMs: 60_000,
      breakMs: 0,
      longBreakMs: 0,
      rounds: 1,
      silence: false,
      keepAwake: false,
    });
    const toastSpy = jest.spyOn(toastManager, 'showToast').mockImplementation();

    const res = await importBackup();
    expect(res.ok).toBe(false);
    expect(toastSpy).toHaveBeenCalledWith(
      expect.stringContaining('active focus session'),
      'error',
    );
    expect(pick).not.toHaveBeenCalled();

    await focusController.stop();
    toastSpy.mockRestore();
  });

  it('importBackup picks, validates, confirms, restores DB + MMKV, emits events, toasts, and navigates Home', async () => {
    const fake = createSqliteLikeFakeDb();
    setDb(fake.db);

    const backupJson = JSON.stringify({
      app: 'study-dojo',
      format: 1,
      schemaVersion: 5,
      exportedAt: 1000,
      data: {
        subjects: [
          {
            id: 's_new',
            name: 'Biology',
            color: '#2EC4B6',
            sort_order: 0,
            created_at: 100,
          },
        ],
        sessions: [
          {
            id: 'sess_new',
            subject_id: 's_new',
            mode: 'countdown',
            planned_secs: 600,
            focused_secs: 600,
            started_at: 100,
            ended_at: 700,
            day: '2026-12-06',
            finished: 1,
          },
        ],
        cards: {
          cards: [
            {
              id: 'c_new',
              subject_id: 's_new',
              front: 'Mitochondria',
              back: 'Powerhouse',
              ease: 2.5,
              interval_days: 3,
              reps: 2,
              lapses: 0,
              due_at: 9999999,
              introduced_at: 100,
              last_reviewed_at: 200,
              created_at: 100,
              updated_at: 200,
            },
          ],
          reviews: [],
        },
        settings: {
          'settings.dailyGoalMin': 150,
          'prefs.themeMode': 'light',
        },
      },
    });

    (pick as jest.Mock).mockResolvedValueOnce([
      { uri: 'content://downloads/backup.json', name: 'backup.json' },
    ]);
    (keepLocalCopy as jest.Mock).mockResolvedValueOnce([
      {
        status: 'success',
        sourceUri: 'content://downloads/backup.json',
        localUri: 'file:///mock/cache/copied.json',
      },
    ]);
    (RNFS.stat as jest.Mock).mockResolvedValueOnce({ size: backupJson.length });
    (RNFS.readFile as jest.Mock).mockResolvedValueOnce(backupJson);

    const confirmSpy = jest
      .spyOn(dialogManager, 'confirm')
      .mockResolvedValueOnce(true);
    const toastSpy = jest.spyOn(toastManager, 'showToast').mockImplementation();
    const navSpy = jest.spyOn(navRef, 'navigateTo').mockImplementation();
    const restoredListener = jest.fn();
    const unsub = eventBus.on('backup/restored', restoredListener);

    const res = await importBackup();

    expect(res.ok).toBe(true);
    expect(confirmSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        destructive: true,
        message: expect.stringContaining('1 subjects, 1 cards, 1 sessions'),
      }),
    );
    expect(fake.subjects.map(s => s.id)).toEqual(['s_new']);
    expect(fake.cards.map(c => c.id)).toEqual(['c_new']);
    expect(fake.sessions.map(s => s.id)).toEqual(['sess_new']);
    expect(getJSON('settings.dailyGoalMin')).toBe(150);
    expect(getJSON('prefs.themeMode')).toBe('light');
    expect(restoredListener).toHaveBeenCalledTimes(1);
    expect(toastSpy).toHaveBeenCalledWith('Backup restored', 'success');
    expect(navSpy).toHaveBeenCalledWith('home');

    unsub();
    confirmSpy.mockRestore();
    toastSpy.mockRestore();
    navSpy.mockRestore();
  });

  it('handles document picker cancellation silently without error toast', async () => {
    const fake = createSqliteLikeFakeDb();
    setDb(fake.db);
    (pick as jest.Mock).mockRejectedValueOnce({
      code: errorCodes.OPERATION_CANCELED,
      message: 'User canceled',
    });
    const toastSpy = jest.spyOn(toastManager, 'showToast').mockImplementation();

    const res = await importBackup();
    expect(res).toEqual({ ok: false, cancelled: true });
    expect(toastSpy).not.toHaveBeenCalled();
    toastSpy.mockRestore();
  });

  it('BackupSection renders Export backup (Never / date caption) and Import backup', async () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = ReactTestRenderer.create(
        <ThemeProvider>
          <BackupSection />
        </ThemeProvider>,
      );
    });

    const texts = renderer.root
      .findAllByType(require('react-native').Text)
      .map(n => String(n.props.children));

    expect(texts).toContain('YOUR DATA');
    expect(texts).toContain('Export backup');
    expect(texts).toContain('Never');
    expect(texts).toContain('Import backup');

    const march12 = new Date(2027, 2, 12, 9, 0, 0).getTime();
    await act(async () => {
      lastExportAtSetting.set(march12);
    });

    const updatedTexts = renderer.root
      .findAllByType(require('react-native').Text)
      .map(n => String(n.props.children));
    expect(updatedTexts).toContain('Last backup: 12 Mar 2027');

    await act(async () => {
      renderer.unmount();
    });
  });
});
