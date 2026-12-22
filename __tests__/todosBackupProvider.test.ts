import { type Db, setDb } from '@/core/db';
import {
  todosBackupProvider,
  validateTodosBackup,
} from '@/features/todos/data/backupProvider';
import type { TodoRow } from '@/features/todos/logic/types';

function createFakeBackupDb(): Db & {
  rows: TodoRow[];
  ops: string[];
} {
  let rows: TodoRow[] = [];
  const ops: string[] = [];

  return {
    get rows() {
      return rows;
    },
    get ops() {
      return ops;
    },
    async exec(sql: string, params: unknown[] = []): Promise<void> {
      const s = sql.replace(/\s+/g, ' ').trim();
      if (s === 'DELETE FROM todos;') {
        ops.push('clear');
        rows = [];
        return;
      }
      if (s.startsWith('INSERT INTO todos')) {
        const [id, parent_id, day, title, done, done_at, sort_order, created_at, updated_at] =
          params as [string, string | null, string, string, number, number | null, number, number, number];
        if (parent_id !== null && !rows.some(r => r.id === parent_id)) {
          throw new Error(`FOREIGN KEY failed: missing parent ${parent_id}`);
        }
        ops.push(`insert:${id}:${parent_id === null ? 'parent' : 'child'}`);
        rows.push({ id, parent_id, day, title, done, done_at, sort_order, created_at, updated_at });
      }
    },
    async query<T>(): Promise<T[]> {
      return rows as unknown as T[];
    },
    async queryOne<T>(): Promise<T | null> {
      return null;
    },
    async transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
      return fn(this);
    },
  };
}

describe('todosBackupProvider', () => {
  it('round-trips rows cleanly, treats missing todos key as empty, and clears rows', async () => {
    const db = createFakeBackupDb();
    setDb(db);

    const payload: TodoRow[] = [
      // Child listed BEFORE parent intentionally to test parent-first insert ordering
      {
        id: 'c1',
        parent_id: 'p1',
        day: '2026-12-20',
        title: 'EC2',
        done: 1,
        done_at: 200,
        sort_order: 0,
        created_at: 10,
        updated_at: 200,
      },
      {
        id: 'p1',
        parent_id: null,
        day: '2026-12-20',
        title: 'AWS',
        done: 0, // intentionally out-of-sync to test normalization
        done_at: null,
        sort_order: 0,
        created_at: 5,
        updated_at: 5,
      },
    ];

    await todosBackupProvider.import(payload, db);

    // Parents inserted before children
    expect(db.ops).toEqual(['insert:p1:parent', 'insert:c1:child']);

    // Parent normalized to done=1 with done_at=200 because all children are done
    const parent = db.rows.find(r => r.id === 'p1');
    expect(parent?.done).toBe(1);
    expect(parent?.done_at).toBe(200);

    const exported = await todosBackupProvider.export();
    expect(exported).toHaveLength(2);

    await todosBackupProvider.clear(db);
    expect(db.rows).toEqual([]);

    // Missing todos key (undefined) is treated as empty without error
    await todosBackupProvider.import(undefined, db);
    expect(db.rows).toEqual([]);
  });

  it('normalizes parent to open when at least one child is incomplete', () => {
    const res = validateTodosBackup([
      { id: 'p1', parent_id: null, day: '2026-12-20', title: 'AWS', done: 1, done_at: 999 },
      { id: 'c1', parent_id: 'p1', day: '2026-12-20', title: 'EC2', done: true },
      { id: 'c2', parent_id: 'p1', day: '2026-12-20', title: 'IAM', done: false },
    ]);

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const p1 = res.value.find(r => r.id === 'p1');
    expect(p1?.done).toBe(0);
    expect(p1?.done_at).toBeNull();
  });

  it('rejects every invalid payload shape cleanly', () => {
    expect(validateTodosBackup('bad').ok).toBe(false);
    expect(validateTodosBackup([null]).ok).toBe(false);
    expect(validateTodosBackup([{ id: '', day: '2026-12-20', title: 'A', done: 0 }]).ok).toBe(false);
    expect(
      validateTodosBackup([
        { id: 'dup', day: '2026-12-20', title: 'A', done: 0 },
        { id: 'dup', day: '2026-12-20', title: 'B', done: 0 },
      ]).ok,
    ).toBe(false);
    expect(validateTodosBackup([{ id: '1', day: '2026-02-30', title: 'A', done: 0 }]).ok).toBe(false);
    expect(validateTodosBackup([{ id: '1', day: '2026-12-20', title: '  ', done: 0 }]).ok).toBe(false);
    expect(
      validateTodosBackup([{ id: '1', day: '2026-12-20', title: 'x'.repeat(121), done: 0 }]).ok,
    ).toBe(false);
    expect(validateTodosBackup([{ id: '1', day: '2026-12-20', title: 'A', done: 2 }]).ok).toBe(false);
    expect(
      validateTodosBackup([{ id: '1', day: '2026-12-20', title: 'A', done: 0, sort_order: -1 }]).ok,
    ).toBe(false);
    // Missing parent
    expect(
      validateTodosBackup([{ id: 'c1', parent_id: 'missing', day: '2026-12-20', title: 'Sub', done: 0 }])
        .ok,
    ).toBe(false);
    // Different day from parent
    expect(
      validateTodosBackup([
        { id: 'p1', parent_id: null, day: '2026-12-20', title: 'AWS', done: 0 },
        { id: 'c1', parent_id: 'p1', day: '2026-12-19', title: 'EC2', done: 0 },
      ]).ok,
    ).toBe(false);
    // Depth > 2
    expect(
      validateTodosBackup([
        { id: 'p1', parent_id: null, day: '2026-12-20', title: 'AWS', done: 0 },
        { id: 'c1', parent_id: 'p1', day: '2026-12-20', title: 'EC2', done: 0 },
        { id: 'g1', parent_id: 'c1', day: '2026-12-20', title: 'Spot', done: 0 },
      ]).ok,
    ).toBe(false);
  });
});
