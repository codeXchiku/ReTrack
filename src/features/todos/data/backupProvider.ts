import { type Db, getDb } from '@/core/db';
import type { BackupProvider } from '@/core/registry/types';
import { isValidDayString, validateTitle } from '../logic/todoRules';
import type { TodoRow } from '../logic/types';

export type TodosValidationResult =
  | { ok: true; value: TodoRow[] }
  | { ok: false; reason: string };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function parseDoneFlag(value: unknown): 0 | 1 | null {
  if (value === 0 || value === false) {
    return 0;
  }
  if (value === 1 || value === true) {
    return 1;
  }
  return null;
}

/**
 * Validates and normalizes exported todos rows.
 * - Undefined payload (older backups created before todos existed) returns empty rows.
 * - Rejects duplicate ids, bad types, invalid titles, invalid dates, missing parents,
 *   cross-day children, and depth > 2.
 * - Normalizes parent done/done_at when sub-tasks exist.
 */
export function validateTodosBackup(data: unknown): TodosValidationResult {
  if (data === undefined) {
    return { ok: true, value: [] };
  }
  if (!Array.isArray(data)) {
    return { ok: false, reason: 'todos payload must be an array' };
  }

  const seenIds = new Set<string>();
  const rows: TodoRow[] = [];

  for (let i = 0; i < data.length; i += 1) {
    const raw = data[i];
    if (!isPlainObject(raw)) {
      return { ok: false, reason: `todos[${i}] must be an object` };
    }

    if (typeof raw.id !== 'string' || raw.id.trim().length === 0) {
      return { ok: false, reason: `todos[${i}].id must be a non-empty string` };
    }
    if (seenIds.has(raw.id)) {
      return { ok: false, reason: `duplicate todo id "${raw.id}"` };
    }
    seenIds.add(raw.id);

    let parentId: string | null = null;
    if (raw.parent_id !== undefined && raw.parent_id !== null) {
      if (typeof raw.parent_id !== 'string' || raw.parent_id.trim().length === 0) {
        return {
          ok: false,
          reason: `todos[${i}].parent_id must be null or a non-empty string`,
        };
      }
      parentId = raw.parent_id;
    }

    if (typeof raw.day !== 'string' || !isValidDayString(raw.day)) {
      return {
        ok: false,
        reason: `todos[${i}].day must be a valid YYYY-MM-DD date`,
      };
    }

    if (typeof raw.title !== 'string') {
      return { ok: false, reason: `todos[${i}].title must be a string` };
    }
    const titleCheck = validateTitle(raw.title);
    if (!titleCheck.ok) {
      return {
        ok: false,
        reason:
          titleCheck.error === 'empty'
            ? `todos[${i}].title must not be empty`
            : `todos[${i}].title exceeds 120 characters`,
      };
    }

    const doneFlag = parseDoneFlag(raw.done);
    if (doneFlag === null) {
      return {
        ok: false,
        reason: `todos[${i}].done must be 0, 1, or boolean`,
      };
    }

    let doneAt: number | null = null;
    if (raw.done_at !== undefined && raw.done_at !== null) {
      if (!isNonNegInt(raw.done_at)) {
        return {
          ok: false,
          reason: `todos[${i}].done_at must be null or a non-negative integer`,
        };
      }
      doneAt = raw.done_at;
    }

    let sortOrder = 0;
    if (raw.sort_order !== undefined) {
      if (!isNonNegInt(raw.sort_order)) {
        return {
          ok: false,
          reason: `todos[${i}].sort_order must be a non-negative integer`,
        };
      }
      sortOrder = raw.sort_order;
    }

    let createdAt = 0;
    if (raw.created_at !== undefined) {
      if (!isNonNegInt(raw.created_at)) {
        return {
          ok: false,
          reason: `todos[${i}].created_at must be a non-negative integer`,
        };
      }
      createdAt = raw.created_at;
    }

    let updatedAt = createdAt;
    if (raw.updated_at !== undefined) {
      if (!isNonNegInt(raw.updated_at)) {
        return {
          ok: false,
          reason: `todos[${i}].updated_at must be a non-negative integer`,
        };
      }
      updatedAt = raw.updated_at;
    }

    rows.push({
      id: raw.id,
      parent_id: parentId,
      day: raw.day,
      title: titleCheck.value,
      done: doneFlag,
      done_at: doneFlag === 1 ? doneAt : null,
      sort_order: sortOrder,
      created_at: createdAt,
      updated_at: updatedAt,
    });
  }

  const byId = new Map<string, TodoRow>();
  for (const row of rows) {
    byId.set(row.id, row);
  }

  const childrenByParent = new Map<string, TodoRow[]>();
  for (const row of rows) {
    if (row.parent_id !== null) {
      const parent = byId.get(row.parent_id);
      if (!parent) {
        return {
          ok: false,
          reason: `todo "${row.id}" references missing parent "${row.parent_id}"`,
        };
      }
      if (parent.parent_id !== null) {
        return {
          ok: false,
          reason: `todo "${row.id}" exceeds maximum depth of 2`,
        };
      }
      if (row.day !== parent.day) {
        return {
          ok: false,
          reason: `sub-task "${row.id}" day must match parent "${parent.id}"`,
        };
      }
      const list = childrenByParent.get(parent.id) ?? [];
      list.push(row);
      childrenByParent.set(parent.id, list);
    }
  }

  // Normalize parent completion from children so restored parents stay consistent
  for (const [parentId, children] of childrenByParent.entries()) {
    const parent = byId.get(parentId);
    if (!parent) {
      continue;
    }
    const allChildrenDone = children.every(child => child.done === 1);
    if (allChildrenDone) {
      let maxDoneAt: number | null = parent.done_at;
      for (const child of children) {
        if (child.done_at !== null && (maxDoneAt === null || child.done_at > maxDoneAt)) {
          maxDoneAt = child.done_at;
        }
      }
      parent.done = 1;
      parent.done_at = maxDoneAt ?? parent.updated_at;
    } else {
      parent.done = 0;
      parent.done_at = null;
    }
  }

  return { ok: true, value: rows };
}

export const todosBackupProvider: BackupProvider = {
  id: 'todos',
  order: 35,

  async export(): Promise<TodoRow[]> {
    const db = getDb();
    return db.query<TodoRow>(
      `SELECT id, parent_id, day, title, done, done_at, sort_order, created_at, updated_at
       FROM todos
       ORDER BY day ASC, sort_order ASC, created_at ASC, id ASC;`,
    );
  },

  async clear(db: Db): Promise<void> {
    await db.exec('DELETE FROM todos;');
  },

  async import(data: unknown, db: Db): Promise<void> {
    const result = validateTodosBackup(data);
    if (!result.ok) {
      throw new Error(result.reason);
    }

    const parents = result.value.filter(row => row.parent_id === null);
    const children = result.value.filter(row => row.parent_id !== null);

    for (const row of [...parents, ...children]) {
      await db.exec(
        `INSERT INTO todos (id, parent_id, day, title, done, done_at, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          row.id,
          row.parent_id,
          row.day,
          row.title,
          row.done,
          row.done_at,
          row.sort_order,
          row.created_at,
          row.updated_at,
        ],
      );
    }
  },
};
