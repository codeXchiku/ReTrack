import type { Migration } from '../migrate';

/**
 * Migration 0006: creates the two-level day-scoped todos table and indices.
 */
export const migration0006: Migration = {
  id: 6,
  name: '0006_todos',
  up: [
    `CREATE TABLE todos (
      id TEXT PRIMARY KEY,
      parent_id TEXT REFERENCES todos(id) ON DELETE CASCADE,
      day TEXT NOT NULL,
      title TEXT NOT NULL,
      done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0,1)),
      done_at INTEGER,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );`,
    'CREATE INDEX idx_todos_day ON todos(day);',
    'CREATE INDEX idx_todos_parent ON todos(parent_id);',
  ],
};
