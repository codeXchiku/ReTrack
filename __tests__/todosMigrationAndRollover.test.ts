import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { type Db, getLatestMigrationId, migrations, runMigrations, setDb } from '@/core/db';
import { useToday, type Clock } from '@/core/time';
import { useDayTodos, usePendingPastDays } from '@/features/todos/hooks/useTodosHooks';
import type { TodoRow } from '@/features/todos/logic/types';

function createMigrationAndCascadeDb(): Db & {
  schemaMigrations: { id: number; name: string; applied_at: number }[];
  stmts: string[];
} {
  const schemaMigrations: { id: number; name: string; applied_at: number }[] = [];
  const stmts: string[] = [];

  return {
    schemaMigrations,
    stmts,
    async exec(sql: string, params: unknown[] = []): Promise<void> {
      stmts.push(sql);
      if (sql.includes('INSERT INTO schema_migrations')) {
        const [id, name, applied_at] = params as [number, string, number];
        schemaMigrations.push({ id, name, applied_at });
      }
    },
    async query<T>(sql: string): Promise<T[]> {
      if (sql.includes('FROM schema_migrations')) {
        if (sql.includes('MAX(id)')) {
          const maxId = schemaMigrations.length
            ? Math.max(...schemaMigrations.map(m => m.id))
            : null;
          return [{ maxId }] as unknown as T[];
        }
        return schemaMigrations as unknown as T[];
      }
      return [];
    },
    async queryOne<T>(sql: string): Promise<T | null> {
      const list = await this.query<T>(sql);
      return list[0] ?? null;
    },
    async transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
      return fn(this);
    },
  };
}

describe('migration 0006_todos and midnight rollover', () => {
  it('applies 0006 on top of 0001..0005 exactly once with cascade FK DDL', async () => {
    const db = createMigrationAndCascadeDb();

    // Apply 0001..0005 first
    await runMigrations(db, migrations.slice(0, 5), 1000);
    expect(await getLatestMigrationId(db)).toBe(5);

    // Apply full list (only 0006 should execute)
    const countBefore = db.stmts.length;
    await runMigrations(db, migrations, 2000);

    expect(await getLatestMigrationId(db)).toBe(6);
    expect(db.schemaMigrations.map(m => m.name)).toEqual([
      '0001_app_meta',
      '0002_subjects',
      '0003_sessions',
      '0004_cards',
      '0005_reviews',
      '0006_todos',
    ]);

    const newStmts = db.stmts.slice(countBefore).join('\n');
    expect(newStmts).toContain('CREATE TABLE todos');
    expect(newStmts).toContain('parent_id TEXT REFERENCES todos(id) ON DELETE CASCADE');
    expect(newStmts).toContain('CREATE INDEX idx_todos_day ON todos(day);');
    expect(newStmts).toContain('CREATE INDEX idx_todos_parent ON todos(parent_id);');

    // Re-running migrations is a no-op
    const countAfter = db.stmts.length;
    await runMigrations(db, migrations, 3000);
    expect(db.stmts.length).toBe(countAfter);
  });

  it('updates today -> yesterday and reloads Home hooks across midnight rollover', async () => {
    jest.useFakeTimers();
    const initialMs = new Date(2026, 11, 20, 23, 59, 58, 0).getTime();
    let currentNow = initialMs;
    const clock: Clock = { now: () => currentNow };

    const storedRows: TodoRow[] = [
      {
        id: 'p1',
        parent_id: null,
        day: '2026-12-20',
        title: 'Finish AWS',
        done: 0,
        done_at: null,
        sort_order: 0,
        created_at: 100,
        updated_at: 100,
      },
    ];

    setDb({
      async exec() {},
      async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
        if (sql.includes('WHERE day = ?')) {
          const [day] = params as [string];
          return storedRows.filter(r => r.day === day) as unknown as T[];
        }
        if (sql.includes('HAVING SUM(CASE WHEN done = 0')) {
          const [todayDay] = params as [string];
          return storedRows
            .filter(r => r.day < todayDay && r.done === 0)
            .map(r => ({ day: r.day, done: 0, left_count: 1, total: 1 })) as unknown as T[];
        }
        if (sql.includes('SELECT COUNT(DISTINCT day) AS cnt')) {
          const [todayDay] = params as [string];
          const days = new Set(storedRows.filter(r => r.day < todayDay).map(r => r.day));
          return [{ cnt: days.size }] as unknown as T[];
        }
        return [];
      },
      async queryOne<T>(sql: string, params: unknown[] = []): Promise<T | null> {
        const list = await this.query<T>(sql, params);
        return list[0] ?? null;
      },
      async transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
        return fn(this);
      },
    });

    let latestState: {
      todayStr: string;
      todayCount: number;
      pendingDays: string[];
    } | null = null;

    function Probe(): null {
      const todayStr = useToday(clock);
      const dayTodos = useDayTodos(todayStr, clock);
      const pending = usePendingPastDays(3, clock);
      latestState = {
        todayStr,
        todayCount: dayTodos.summary.total,
        pendingDays: pending.days.map(d => d.day),
      };
      return null;
    }

    let root: renderer.ReactTestRenderer;
    await act(async () => {
      root = renderer.create(React.createElement(Probe));
    });

    expect(latestState).toEqual({
      todayStr: '2026-12-20',
      todayCount: 1,
      pendingDays: [],
    });

    // Advance injected clock past midnight and fire midnight timer
    currentNow = new Date(2026, 11, 21, 0, 0, 1, 0).getTime();
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });

    expect(latestState).toEqual({
      todayStr: '2026-12-21',
      todayCount: 0,
      pendingDays: ['2026-12-20'],
    });

    act(() => {
      root!.unmount();
    });
    jest.useRealTimers();
  });
});
