import type { Db } from '@/core/db';
import { eventBus } from '@/core/events';
import {
  addTodo,
  countPastDays,
  deleteDay,
  deleteTodo,
  listDay,
  listPastDays,
  listPendingPastDays,
  renameTodo,
  toggleTodo,
} from '@/features/todos/data/todosRepo';
import type { TodoRow } from '@/features/todos/logic/types';

function createFakeTodosDb(): Db & {
  rows: TodoRow[];
  failOnUpdateCount: number;
} {
  let rows: TodoRow[] = [];
  let failOnUpdateCount = 0;
  let updateCounter = 0;

  return {
    get rows() {
      return rows;
    },
    get failOnUpdateCount() {
      return failOnUpdateCount;
    },
    set failOnUpdateCount(n: number) {
      failOnUpdateCount = n;
      updateCounter = 0;
    },

    async exec(sql: string, params: unknown[] = []): Promise<void> {
      const s = sql.replace(/\s+/g, ' ').trim();

      if (s.startsWith('INSERT INTO todos')) {
        const [id, parent_id, day, title, done, done_at, sort_order, created_at, updated_at] =
          params as [string, string | null, string, string, number, number | null, number, number, number];
        rows.push({ id, parent_id, day, title, done, done_at, sort_order, created_at, updated_at });
        return;
      }

      if (s.startsWith('UPDATE todos SET done =')) {
        updateCounter += 1;
        if (failOnUpdateCount > 0 && updateCounter === failOnUpdateCount) {
          throw new Error('Simulated failure on statement');
        }
        const [done, done_at, updated_at, id] = params as [number, number | null, number, string];
        rows = rows.map(r => (r.id === id ? { ...r, done, done_at, updated_at } : r));
        return;
      }

      if (s.startsWith('UPDATE todos SET title =')) {
        const [title, updated_at, id] = params as [string, number, string];
        rows = rows.map(r => (r.id === id ? { ...r, title, updated_at } : r));
        return;
      }

      if (s === 'DELETE FROM todos WHERE id = ?;') {
        const [targetId] = params as [string];
        // Simulate ON DELETE CASCADE
        rows = rows.filter(r => r.id !== targetId && r.parent_id !== targetId);
        return;
      }

      if (s === 'DELETE FROM todos WHERE day = ?;') {
        const [day] = params as [string];
        rows = rows.filter(r => r.day !== day);
      }
    },

    async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      const s = sql.replace(/\s+/g, ' ').trim();

      if (s.includes('SELECT COUNT(DISTINCT day) AS cnt')) {
        const [todayDay] = params as [string];
        const days = new Set(rows.filter(r => r.day < todayDay && r.parent_id === null).map(r => r.day));
        return [{ cnt: days.size }] as unknown as T[];
      }

      if (s.includes('SELECT COUNT(*) AS cnt FROM todos WHERE parent_id = ?')) {
        const [parentId] = params as [string];
        return [{ cnt: rows.filter(r => r.parent_id === parentId).length }] as unknown as T[];
      }

      if (s.includes('SELECT COUNT(*) AS cnt FROM todos WHERE day = ? AND parent_id IS NULL')) {
        const [day] = params as [string];
        return [{ cnt: rows.filter(r => r.day === day && r.parent_id === null).length }] as unknown as T[];
      }

      if (s.includes('SELECT MAX(sort_order) AS maxOrder FROM todos WHERE parent_id = ?')) {
        const [parentId] = params as [string];
        const list = rows.filter(r => r.parent_id === parentId);
        return [{ maxOrder: list.length ? Math.max(...list.map(r => r.sort_order)) : null }] as unknown as T[];
      }

      if (s.includes('SELECT MAX(sort_order) AS maxOrder FROM todos WHERE day = ? AND parent_id IS NULL')) {
        const [day] = params as [string];
        const list = rows.filter(r => r.day === day && r.parent_id === null);
        return [{ maxOrder: list.length ? Math.max(...list.map(r => r.sort_order)) : null }] as unknown as T[];
      }

      if (s.includes('HAVING SUM(CASE WHEN done = 0')) {
        const [todayDay, limit] = params as [string, number];
        const map = new Map<string, { done: number; left_count: number; total: number }>();
        for (const r of rows) {
          if (r.day < todayDay && r.parent_id === null) {
            const cur = map.get(r.day) ?? { done: 0, left_count: 0, total: 0 };
            cur.total += 1;
            if (r.done === 1) cur.done += 1;
            else cur.left_count += 1;
            map.set(r.day, cur);
          }
        }
        return Array.from(map.entries())
          .filter(([, v]) => v.left_count > 0)
          .sort(([a], [b]) => b.localeCompare(a))
          .slice(0, limit)
          .map(([day, v]) => ({ day, ...v })) as unknown as T[];
      }

      if (s.includes('GROUP BY day ORDER BY day DESC LIMIT ? OFFSET ?;')) {
        const [todayDay, limit, offset] = params as [string, number, number];
        const map = new Map<string, { done: number; left_count: number; total: number }>();
        for (const r of rows) {
          if (r.day < todayDay && r.parent_id === null) {
            const cur = map.get(r.day) ?? { done: 0, left_count: 0, total: 0 };
            cur.total += 1;
            if (r.done === 1) cur.done += 1;
            else cur.left_count += 1;
            map.set(r.day, cur);
          }
        }
        return Array.from(map.entries())
          .sort(([a], [b]) => b.localeCompare(a))
          .slice(offset, offset + limit)
          .map(([day, v]) => ({ day, ...v })) as unknown as T[];
      }

      if (s.includes('FROM todos WHERE day = ?')) {
        const [day] = params as [string];
        return rows
          .filter(r => r.day === day)
          .sort((a, b) => a.sort_order - b.sort_order || a.created_at - b.created_at) as unknown as T[];
      }

      if (s.includes('FROM todos WHERE id = ? OR parent_id = ?')) {
        const [rootId, parentId] = params as [string, string];
        return rows
          .filter(r => r.id === rootId || r.parent_id === parentId)
          .sort((a, b) => a.sort_order - b.sort_order || a.created_at - b.created_at) as unknown as T[];
      }

      if (s.includes('FROM todos WHERE id = ?;')) {
        const [id] = params as [string];
        return rows.filter(r => r.id === id) as unknown as T[];
      }

      return [];
    },

    async queryOne<T>(sql: string, params: unknown[] = []): Promise<T | null> {
      const list = await this.query<T>(sql, params);
      return list[0] ?? null;
    },

    async transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
      const snapshot = rows.map(r => ({ ...r }));
      try {
        return await fn(this);
      } catch (err) {
        rows = snapshot;
        throw err;
      }
    },
  };
}

describe('todosRepo', () => {
  const dayToday = '2026-12-20';
  const nowToday = new Date(2026, 11, 20, 14, 0, 0).getTime();

  it('validates addTodo: past day, empty/too_long, missing parent, depth > 2, different day, limits', async () => {
    const db = createFakeTodosDb();

    expect(await addTodo({ day: '2026-12-19', title: 'Old' }, nowToday, db)).toEqual({
      ok: false,
      error: 'past_day',
    });
    expect(await addTodo({ day: dayToday, title: '  ' }, nowToday, db)).toEqual({
      ok: false,
      error: 'empty',
    });
    expect(await addTodo({ day: dayToday, title: 'x'.repeat(121) }, nowToday, db)).toEqual({
      ok: false,
      error: 'too_long',
    });
    expect(await addTodo({ day: dayToday, parentId: 'missing', title: 'Sub' }, nowToday, db)).toEqual({
      ok: false,
      error: 'parent_invalid',
    });

    const parent = await addTodo({ day: dayToday, title: 'AWS' }, nowToday, db);
    expect(parent.ok).toBe(true);
    if (!parent.ok) return;

    const child = await addTodo({ day: dayToday, parentId: parent.value.id, title: 'EC2' }, nowToday + 1, db);
    expect(child.ok).toBe(true);
    if (!child.ok) return;

    // Depth 3 rejected
    expect(
      await addTodo({ day: dayToday, parentId: child.value.id, title: 'Grandchild' }, nowToday + 2, db),
    ).toEqual({ ok: false, error: 'parent_invalid' });

    // Parent in a different day rejected (simulate tomorrow vs today parent)
    const tomorrowMs = new Date(2026, 11, 21, 10, 0, 0).getTime();
    expect(
      await addTodo({ day: '2026-12-21', parentId: parent.value.id, title: 'CrossDay' }, tomorrowMs, db),
    ).toEqual({ ok: false, error: 'parent_invalid' });

    // Sub-task limit at 30
    for (let i = 1; i < 30; i++) {
      const res = await addTodo({ day: dayToday, parentId: parent.value.id, title: `Sub ${i}` }, nowToday + 10 + i, db);
      expect(res.ok).toBe(true);
    }
    expect(
      await addTodo({ day: dayToday, parentId: parent.value.id, title: 'Sub 31' }, nowToday + 99, db),
    ).toEqual({ ok: false, error: 'limit_reached' });

    // Top-level limit at 50
    for (let i = 1; i < 50; i++) {
      const res = await addTodo({ day: dayToday, title: `Top ${i}` }, nowToday + 100 + i, db);
      expect(res.ok).toBe(true);
    }
    expect(await addTodo({ day: dayToday, title: 'Top 51' }, nowToday + 999, db)).toEqual({
      ok: false,
      error: 'limit_reached',
    });
  });

  it('keeps toggle atomic and rolls back completely if second statement fails', async () => {
    const db = createFakeTodosDb();
    const events: string[] = [];
    const unsub = eventBus.on('todos/changed', p => events.push(p.day));

    const p = await addTodo({ day: dayToday, title: 'AWS' }, nowToday, db);
    if (!p.ok) throw new Error('expected parent');
    const c = await addTodo({ day: dayToday, parentId: p.value.id, title: 'EC2' }, nowToday + 1, db);
    if (!c.ok) throw new Error('expected child');

    events.length = 0;
    db.failOnUpdateCount = 2; // Fails when updating parent after updating child

    await expect(toggleTodo(c.value.id, nowToday + 10, db)).rejects.toThrow('Simulated failure');
    expect(db.rows.every(r => r.done === 0)).toBe(true);
    expect(events).toEqual([]); // Must NOT emit on failed tx

    db.failOnUpdateCount = 0;
    const okRes = await toggleTodo(c.value.id, nowToday + 20, db);
    expect(okRes).toEqual({
      ok: true,
      value: {
        id: c.value.id,
        day: dayToday,
        done: true,
        parentAutoCompleted: true,
        parentReopened: false,
        parentTitle: 'AWS',
      },
    });
    expect(events).toEqual([dayToday]);
    expect(db.rows.every(r => r.done === 1)).toBe(true);
    unsub();
  });

  it('cascades parent deletion, updates parent on child deletion, renames, and emits once per mutation', async () => {
    const db = createFakeTodosDb();
    const events: string[] = [];
    const unsub = eventBus.on('todos/changed', p => events.push(p.day));

    const p1 = await addTodo({ day: dayToday, title: 'AWS' }, nowToday, db);
    const p2 = await addTodo({ day: dayToday, title: 'React' }, nowToday + 1, db);
    if (!p1.ok || !p2.ok) throw new Error('seed failed');

    const c1 = await addTodo({ day: dayToday, parentId: p1.value.id, title: 'EC2' }, nowToday + 2, db);
    const c2 = await addTodo({ day: dayToday, parentId: p1.value.id, title: 'IAM' }, nowToday + 3, db);
    if (!c1.ok || !c2.ok) throw new Error('child seed failed');

    await toggleTodo(c1.value.id, nowToday + 4, db);
    events.length = 0;

    // Deleting remaining open child c2 auto-completes parent p1
    const delChild = await deleteTodo(c2.value.id, nowToday + 5, db);
    expect(delChild.ok).toBe(true);
    expect(events).toEqual([dayToday]);
    const dayItems = await listDay(dayToday, db);
    expect(dayItems.find(t => t.id === p1.value.id)?.done).toBe(true);

    // Rename works and emits once
    events.length = 0;
    const ren = await renameTodo(p2.value.id, 'React Native', nowToday + 6, db);
    expect(ren.ok).toBe(true);
    expect(events).toEqual([dayToday]);

    // Deleting parent cascades to child c1
    events.length = 0;
    await deleteTodo(p1.value.id, nowToday + 7, db);
    expect(events).toEqual([dayToday]);
    expect((await listDay(dayToday, db)).map(t => t.id)).toEqual([p2.value.id]);

    // deleteDay clears all items for day
    events.length = 0;
    await deleteDay(dayToday, db);
    expect(events).toEqual([dayToday]);
    expect(await listDay(dayToday, db)).toEqual([]);
    unsub();
  });

  it('lists pending past days and pages full history newest first', async () => {
    const db = createFakeTodosDb();
    db.rows.push(
      // Today (must be excluded from past lists)
      { id: 't0', parent_id: null, day: '2026-12-20', title: 'Today', done: 0, done_at: null, sort_order: 0, created_at: 1, updated_at: 1 },
      // Yesterday: 1 done, 1 open -> included in pending
      { id: 'y1', parent_id: null, day: '2026-12-19', title: 'Y1', done: 1, done_at: 2, sort_order: 0, created_at: 1, updated_at: 1 },
      { id: 'y2', parent_id: null, day: '2026-12-19', title: 'Y2', done: 0, done_at: null, sort_order: 1, created_at: 2, updated_at: 2 },
      { id: 'yc1', parent_id: 'y2', day: '2026-12-19', title: 'YC1', done: 0, done_at: null, sort_order: 0, created_at: 3, updated_at: 3 },
      // 2 days ago: all done -> excluded from pending, included in history
      { id: 'd2', parent_id: null, day: '2026-12-18', title: 'DoneDay', done: 1, done_at: 3, sort_order: 0, created_at: 1, updated_at: 1 },
      // 3 days ago: 1 open -> included in pending
      { id: 'd3', parent_id: null, day: '2026-12-17', title: 'OldOpen', done: 0, done_at: null, sort_order: 0, created_at: 1, updated_at: 1 },
    );

    expect(await listPendingPastDays(dayToday, 3, db)).toEqual([
      { day: '2026-12-19', done: 1, left: 1, total: 2 },
      { day: '2026-12-17', done: 0, left: 1, total: 1 },
    ]);

    expect(await countPastDays(dayToday, db)).toBe(3);
    expect(await listPastDays(dayToday, 2, 0, db)).toEqual([
      { day: '2026-12-19', done: 1, left: 1, total: 2 },
      { day: '2026-12-18', done: 1, left: 0, total: 1 },
    ]);
    expect(await listPastDays(dayToday, 2, 2, db)).toEqual([
      { day: '2026-12-17', done: 0, left: 1, total: 1 },
    ]);
  });
});
