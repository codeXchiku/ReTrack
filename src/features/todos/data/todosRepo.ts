import { type Db, getDb } from '@/core/db';
import { eventBus } from '@/core/events';
import { today } from '@/core/time';
import { createId } from '@/core/utils';
import {
  canAddSubtask,
  canAddTopLevel,
  isPastDay,
  isValidDayString,
  validateTitle,
} from '../logic/todoRules';
import {
  buildTree,
  isNodeDone,
  planAfterAddChild,
  planAfterDeleteChild,
  planToggle,
} from '../logic/todoTree';
import type {
  PastDaySummary,
  Todo,
  TodoNode,
  TodoPatch,
  TodoResult,
  TodoRow,
  ToggleTodoOutcome,
} from '../logic/types';

const TODO_COLUMNS =
  'id, parent_id, day, title, done, done_at, sort_order, created_at, updated_at';

export interface AddTodoInput {
  day: string;
  parentId?: string | null;
  title: string;
}

export function rowToTodo(row: TodoRow): Todo {
  return {
    id: row.id,
    parentId: row.parent_id ?? null,
    day: row.day,
    title: row.title,
    done: row.done === 1,
    doneAt: row.done_at ?? null,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function applyPatches(
  tx: Db,
  patches: readonly TodoPatch[],
  now: number,
): Promise<void> {
  for (const patch of patches) {
    await tx.exec(
      'UPDATE todos SET done = ?, done_at = ?, updated_at = ? WHERE id = ?;',
      [patch.done ? 1 : 0, patch.doneAt, now, patch.id],
    );
  }
}

/**
 * Lists all to-do rows (both top-level and sub-tasks) for a given local calendar day.
 */
export async function listDay(day: string, db?: Db): Promise<Todo[]> {
  const database = db ?? getDb();
  const rows = await database.query<TodoRow>(
    `SELECT ${TODO_COLUMNS}
     FROM todos
     WHERE day = ?
     ORDER BY sort_order ASC, created_at ASC, id ASC;`,
    [day],
  );
  return rows.map(rowToTodo);
}

/**
 * Fetches a single to-do row by ID.
 */
export async function getTodo(id: string, db?: Db): Promise<Todo | null> {
  const database = db ?? getDb();
  const row = await database.queryOne<TodoRow>(
    `SELECT ${TODO_COLUMNS} FROM todos WHERE id = ?;`,
    [id],
  );
  return row ? rowToTodo(row) : null;
}

/**
 * Fetches a top-level node with its children (or if given a child ID, its parent node).
 */
export async function getTodoNode(id: string, db?: Db): Promise<TodoNode | null> {
  const database = db ?? getDb();
  const target = await database.queryOne<TodoRow>(
    `SELECT ${TODO_COLUMNS} FROM todos WHERE id = ?;`,
    [id],
  );
  if (!target) {
    return null;
  }
  const rootId = target.parent_id ?? target.id;
  const rows = await database.query<TodoRow>(
    `SELECT ${TODO_COLUMNS}
     FROM todos
     WHERE id = ? OR parent_id = ?
     ORDER BY sort_order ASC, created_at ASC, id ASC;`,
    [rootId, rootId],
  );
  const tree = buildTree(rows.map(rowToTodo));
  return tree.find(node => node.id === rootId) ?? null;
}

interface DaySummaryRow {
  day: string;
  done: number;
  left_count: number;
  total: number;
}

/**
 * Returns past days (strictly before `todayDay`) that still have at least one
 * unfinished top-level to-do, newest first.
 */
export async function listPendingPastDays(
  todayDay: string,
  limit: number,
  db?: Db,
): Promise<PastDaySummary[]> {
  const database = db ?? getDb();
  const safeLimit = Math.max(1, Math.floor(limit));
  const rows = await database.query<DaySummaryRow>(
    `SELECT
       day,
       SUM(CASE WHEN done = 1 THEN 1 ELSE 0 END) AS done,
       SUM(CASE WHEN done = 0 THEN 1 ELSE 0 END) AS left_count,
       COUNT(*) AS total
     FROM todos
     WHERE day < ? AND parent_id IS NULL
     GROUP BY day
     HAVING SUM(CASE WHEN done = 0 THEN 1 ELSE 0 END) > 0
     ORDER BY day DESC
     LIMIT ?;`,
    [todayDay, safeLimit],
  );
  return rows.map(r => ({
    day: r.day,
    done: Number(r.done ?? 0),
    left: Number(r.left_count ?? 0),
    total: Number(r.total ?? 0),
  }));
}

/**
 * Returns all past days (strictly before `todayDay`) with any top-level to-do,
 * newest first, paged via `limit` and `offset`.
 */
export async function listPastDays(
  todayDay: string,
  limit: number,
  offset: number = 0,
  db?: Db,
): Promise<PastDaySummary[]> {
  const database = db ?? getDb();
  const safeLimit = Math.max(1, Math.floor(limit));
  const safeOffset = Math.max(0, Math.floor(offset));
  const rows = await database.query<DaySummaryRow>(
    `SELECT
       day,
       SUM(CASE WHEN done = 1 THEN 1 ELSE 0 END) AS done,
       SUM(CASE WHEN done = 0 THEN 1 ELSE 0 END) AS left_count,
       COUNT(*) AS total
     FROM todos
     WHERE day < ? AND parent_id IS NULL
     GROUP BY day
     ORDER BY day DESC
     LIMIT ? OFFSET ?;`,
    [todayDay, safeLimit, safeOffset],
  );
  return rows.map(r => ({
    day: r.day,
    done: Number(r.done ?? 0),
    left: Number(r.left_count ?? 0),
    total: Number(r.total ?? 0),
  }));
}

/**
 * Counts total distinct past days (strictly before `todayDay`) that have at least one top-level to-do.
 */
export async function countPastDays(
  todayDay: string,
  db?: Db,
): Promise<number> {
  const database = db ?? getDb();
  const row = await database.queryOne<{ cnt: number }>(
    `SELECT COUNT(DISTINCT day) AS cnt
     FROM todos
     WHERE day < ? AND parent_id IS NULL;`,
    [todayDay],
  );
  return Number(row?.cnt ?? 0);
}

/**
 * Adds a new top-level to-do or sub-task for `day` inside a transaction.
 * Rejects past days, invalid titles, depth > 2, cross-day parents, and daily limits.
 */
export async function addTodo(
  input: AddTodoInput,
  now: number = Date.now(),
  db?: Db,
): Promise<TodoResult<Todo>> {
  const todayStr = today(now);
  if (!isValidDayString(input.day) || isPastDay(input.day, todayStr)) {
    return { ok: false, error: 'past_day' };
  }

  const titleCheck = validateTitle(input.title);
  if (!titleCheck.ok) {
    return { ok: false, error: titleCheck.error };
  }

  const parentId = input.parentId ?? null;
  const database = db ?? getDb();

  const txResult = await database.transaction(async (tx): Promise<TodoResult<Todo>> => {
    let sortOrder = 0;

    if (parentId !== null) {
      const parentRow = await tx.queryOne<TodoRow>(
        `SELECT ${TODO_COLUMNS} FROM todos WHERE id = ?;`,
        [parentId],
      );
      if (!parentRow || parentRow.parent_id !== null || parentRow.day !== input.day) {
        return { ok: false, error: 'parent_invalid' };
      }

      const countRow = await tx.queryOne<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM todos WHERE parent_id = ?;',
        [parentId],
      );
      if (!canAddSubtask(Number(countRow?.cnt ?? 0))) {
        return { ok: false, error: 'limit_reached' };
      }

      const orderRow = await tx.queryOne<{ maxOrder: number | null }>(
        'SELECT MAX(sort_order) AS maxOrder FROM todos WHERE parent_id = ?;',
        [parentId],
      );
      sortOrder = orderRow?.maxOrder !== null && orderRow?.maxOrder !== undefined
        ? Number(orderRow.maxOrder) + 1
        : 0;

      const created: Todo = {
        id: createId(),
        parentId,
        day: input.day,
        title: titleCheck.value,
        done: false,
        doneAt: null,
        sortOrder,
        createdAt: now,
        updatedAt: now,
      };

      await tx.exec(
        `INSERT INTO todos (id, parent_id, day, title, done, done_at, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          created.id,
          created.parentId,
          created.day,
          created.title,
          0,
          null,
          created.sortOrder,
          created.createdAt,
          created.updatedAt,
        ],
      );

      const parentPatches = planAfterAddChild(rowToTodo(parentRow), now);
      if (parentPatches.length > 0) {
        await applyPatches(tx, parentPatches, now);
      }

      return { ok: true, value: created };
    }

    const topCountRow = await tx.queryOne<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM todos WHERE day = ? AND parent_id IS NULL;',
      [input.day],
    );
    if (!canAddTopLevel(Number(topCountRow?.cnt ?? 0))) {
      return { ok: false, error: 'limit_reached' };
    }

    const topOrderRow = await tx.queryOne<{ maxOrder: number | null }>(
      'SELECT MAX(sort_order) AS maxOrder FROM todos WHERE day = ? AND parent_id IS NULL;',
      [input.day],
    );
    sortOrder = topOrderRow?.maxOrder !== null && topOrderRow?.maxOrder !== undefined
      ? Number(topOrderRow.maxOrder) + 1
      : 0;

    const created: Todo = {
      id: createId(),
      parentId: null,
      day: input.day,
      title: titleCheck.value,
      done: false,
      doneAt: null,
      sortOrder,
      createdAt: now,
      updatedAt: now,
    };

    await tx.exec(
      `INSERT INTO todos (id, parent_id, day, title, done, done_at, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        created.id,
        null,
        created.day,
        created.title,
        0,
        null,
        created.sortOrder,
        created.createdAt,
        created.updatedAt,
      ],
    );

    return { ok: true, value: created };
  });

  if (txResult.ok) {
    eventBus.emit('todos/changed', { day: input.day });
  }
  return txResult;
}

/**
 * Renames an existing to-do or sub-task on any day (today or past).
 */
export async function renameTodo(
  id: string,
  title: string,
  now: number = Date.now(),
  db?: Db,
): Promise<TodoResult<Todo>> {
  const titleCheck = validateTitle(title);
  if (!titleCheck.ok) {
    return { ok: false, error: titleCheck.error };
  }

  const database = db ?? getDb();
  const txResult = await database.transaction(async (tx): Promise<TodoResult<Todo>> => {
    const existing = await tx.queryOne<TodoRow>(
      `SELECT ${TODO_COLUMNS} FROM todos WHERE id = ?;`,
      [id],
    );
    if (!existing) {
      return { ok: false, error: 'not_found' };
    }

    await tx.exec(
      'UPDATE todos SET title = ?, updated_at = ? WHERE id = ?;',
      [titleCheck.value, now, id],
    );

    return {
      ok: true,
      value: {
        ...rowToTodo(existing),
        title: titleCheck.value,
        updatedAt: now,
      },
    };
  });

  if (txResult.ok) {
    eventBus.emit('todos/changed', { day: txResult.value.day });
  }
  return txResult;
}

/**
 * Atomically toggles a to-do or sub-task and synchronizes its parent/children.
 */
export async function toggleTodo(
  id: string,
  now: number = Date.now(),
  db?: Db,
): Promise<TodoResult<ToggleTodoOutcome>> {
  const database = db ?? getDb();

  const txResult = await database.transaction(
    async (tx): Promise<TodoResult<ToggleTodoOutcome>> => {
      const targetRow = await tx.queryOne<TodoRow>(
        `SELECT ${TODO_COLUMNS} FROM todos WHERE id = ?;`,
        [id],
      );
      if (!targetRow) {
        return { ok: false, error: 'not_found' };
      }

      const rootId = targetRow.parent_id ?? targetRow.id;
      const groupRows = await tx.query<TodoRow>(
        `SELECT ${TODO_COLUMNS}
         FROM todos
         WHERE id = ? OR parent_id = ?
         ORDER BY sort_order ASC, created_at ASC, id ASC;`,
        [rootId, rootId],
      );

      const tree = buildTree(groupRows.map(rowToTodo));
      const node = tree.find(n => n.id === rootId);
      if (!node) {
        return { ok: false, error: 'not_found' };
      }

      const wasParentDone = isNodeDone(node);
      const patches = planToggle(node, id, now);
      await applyPatches(tx, patches, now);

      const targetPatch = patches.find(p => p.id === id);
      const parentPatch = patches.find(p => p.id === rootId);
      const isSubtask = targetRow.parent_id !== null;
      const parentAutoCompleted =
        isSubtask && !wasParentDone && parentPatch?.done === true;
      const parentReopened =
        isSubtask && wasParentDone && parentPatch?.done === false;

      return {
        ok: true,
        value: {
          id,
          day: targetRow.day,
          done: targetPatch ? targetPatch.done : !rowToTodo(targetRow).done,
          parentAutoCompleted,
          parentReopened,
          parentTitle: node.title,
        },
      };
    },
  );

  if (txResult.ok) {
    eventBus.emit('todos/changed', { day: txResult.value.day });
  }
  return txResult;
}

/**
 * Deletes a to-do (cascading to sub-tasks) or deletes a sub-task and updates its parent.
 */
export async function deleteTodo(
  id: string,
  now: number = Date.now(),
  db?: Db,
): Promise<TodoResult<{ day: string }>> {
  const database = db ?? getDb();

  const txResult = await database.transaction(
    async (tx): Promise<TodoResult<{ day: string }>> => {
      const targetRow = await tx.queryOne<TodoRow>(
        `SELECT ${TODO_COLUMNS} FROM todos WHERE id = ?;`,
        [id],
      );
      if (!targetRow) {
        return { ok: false, error: 'not_found' };
      }

      let parentPatches: TodoPatch[] = [];
      if (targetRow.parent_id !== null) {
        const groupRows = await tx.query<TodoRow>(
          `SELECT ${TODO_COLUMNS}
           FROM todos
           WHERE id = ? OR parent_id = ?
           ORDER BY sort_order ASC, created_at ASC, id ASC;`,
          [targetRow.parent_id, targetRow.parent_id],
        );
        const node = buildTree(groupRows.map(rowToTodo)).find(
          n => n.id === targetRow.parent_id,
        );
        if (node) {
          parentPatches = planAfterDeleteChild(node, id, now);
        }
      }

      await tx.exec('DELETE FROM todos WHERE id = ?;', [id]);
      if (parentPatches.length > 0) {
        await applyPatches(tx, parentPatches, now);
      }

      return { ok: true, value: { day: targetRow.day } };
    },
  );

  if (txResult.ok) {
    eventBus.emit('todos/changed', { day: txResult.value.day });
  }
  return txResult;
}

/**
 * Deletes every to-do row belonging to the given calendar day.
 */
export async function deleteDay(day: string, db?: Db): Promise<void> {
  const database = db ?? getDb();
  await database.transaction(async tx => {
    await tx.exec('DELETE FROM todos WHERE day = ?;', [day]);
  });
  eventBus.emit('todos/changed', { day });
}
