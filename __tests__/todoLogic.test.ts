import {
  buildTree,
  childCounts,
  daySummary,
  formatCounts,
  isNodeDone,
  planAfterAddChild,
  planAfterDeleteChild,
  planToggle,
} from '@/features/todos/logic/todoTree';
import {
  canAddSubtask,
  canAddTopLevel,
  dayLabel,
  isPastDay,
  isValidDayString,
  MAX_SUBTASKS_PER_PARENT,
  MAX_TOP_LEVEL_PER_DAY,
  TODO_TITLE_MAX_LEN,
  validateTitle,
} from '@/features/todos/logic/todoRules';
import type { Todo, TodoNode } from '@/features/todos/logic/types';

function makeTodo(overrides: Partial<Todo> & { id: string }): Todo {
  return {
    parentId: null,
    day: '2026-12-20',
    title: overrides.id,
    done: false,
    doneAt: null,
    sortOrder: 0,
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

describe('todos pure logic', () => {
  describe('isNodeDone and childCounts', () => {
    it('uses node.done when there are no sub-tasks', () => {
      const open: TodoNode = { ...makeTodo({ id: 'p1', done: false }), children: [] };
      const done: TodoNode = { ...makeTodo({ id: 'p2', done: true, doneAt: 500 }), children: [] };

      expect(isNodeDone(open)).toBe(false);
      expect(isNodeDone(done)).toBe(true);
      expect(childCounts(open)).toEqual({ done: 0, left: 0, total: 0 });
    });

    it('derives done strictly from children when sub-tasks exist', () => {
      const c1 = makeTodo({ id: 'c1', parentId: 'p1', done: true, doneAt: 10 });
      const c2 = makeTodo({ id: 'c2', parentId: 'p1', done: false });
      const parent: TodoNode = {
        ...makeTodo({ id: 'p1', done: true }), // even if stored flag drifted
        children: [c1, c2],
      };

      expect(isNodeDone(parent)).toBe(false);
      expect(childCounts(parent)).toEqual({ done: 1, left: 1, total: 2 });

      const allDone: TodoNode = {
        ...makeTodo({ id: 'p1', done: false }),
        children: [c1, { ...c2, done: true, doneAt: 20 }],
      };
      expect(isNodeDone(allDone)).toBe(true);
      expect(childCounts(allDone)).toEqual({ done: 2, left: 0, total: 2 });
    });
  });

  describe('buildTree', () => {
    it('orders unfinished before finished, then by sortOrder and createdAt, ignoring orphans', () => {
      const pDone = makeTodo({ id: 'p-done', done: true, doneAt: 200, sortOrder: 0, createdAt: 1 });
      const pOpenB = makeTodo({ id: 'p-open-b', done: false, sortOrder: 2, createdAt: 10 });
      const pOpenA = makeTodo({ id: 'p-open-a', done: false, sortOrder: 1, createdAt: 50 });
      const pOpenSameOrderLater = makeTodo({ id: 'p-open-c', done: false, sortOrder: 1, createdAt: 60 });
      const cDone = makeTodo({ id: 'c1', parentId: 'p-open-a', done: true, doneAt: 300, sortOrder: 0 });
      const cOpen = makeTodo({ id: 'c2', parentId: 'p-open-a', done: false, sortOrder: 5 });
      const orphan = makeTodo({ id: 'orphan', parentId: 'missing-parent', sortOrder: 0 });
      const grandChild = makeTodo({ id: 'grand', parentId: 'c2', sortOrder: 0 });

      const input = [pDone, orphan, pOpenB, cDone, pOpenSameOrderLater, pOpenA, cOpen, grandChild];
      const tree = buildTree(input);

      expect(tree.map(n => n.id)).toEqual(['p-open-a', 'p-open-c', 'p-open-b', 'p-done']);
      expect(tree[0]!.children.map(c => c.id)).toEqual(['c2', 'c1']);
    });

    it('ignores children belonging to a different day than their parent', () => {
      const parent = makeTodo({ id: 'p1', day: '2026-12-20' });
      const mismatchedChild = makeTodo({ id: 'c1', parentId: 'p1', day: '2026-12-19' });
      const tree = buildTree([parent, mismatchedChild]);
      expect(tree).toHaveLength(1);
      expect(tree[0]!.children).toEqual([]);
    });
  });

  describe('planToggle', () => {
    const now = 999999;

    it('ticks the last open sub-task and auto-completes parent', () => {
      const node: TodoNode = {
        ...makeTodo({ id: 'p1', done: false }),
        children: [
          makeTodo({ id: 'c1', parentId: 'p1', done: true, doneAt: 100 }),
          makeTodo({ id: 'c2', parentId: 'p1', done: false }),
        ],
      };
      const snapshot = JSON.stringify(node);
      const patches = planToggle(node, 'c2', now);

      expect(patches).toEqual([
        { id: 'c2', done: true, doneAt: now },
        { id: 'p1', done: true, doneAt: now },
      ]);
      expect(JSON.stringify(node)).toBe(snapshot);
    });

    it('unticks one sub-task of a done parent and re-opens parent', () => {
      const node: TodoNode = {
        ...makeTodo({ id: 'p1', done: true, doneAt: 100 }),
        children: [
          makeTodo({ id: 'c1', parentId: 'p1', done: true, doneAt: 100 }),
          makeTodo({ id: 'c2', parentId: 'p1', done: true, doneAt: 100 }),
        ],
      };

      expect(planToggle(node, 'c1', now)).toEqual([
        { id: 'c1', done: false, doneAt: null },
        { id: 'p1', done: false, doneAt: null },
      ]);
    });

    it('toggles parent with sub-tasks and marks all children done/open together', () => {
      const node: TodoNode = {
        ...makeTodo({ id: 'p1', done: false }),
        children: [
          makeTodo({ id: 'c1', parentId: 'p1', done: true, doneAt: 100 }),
          makeTodo({ id: 'c2', parentId: 'p1', done: false }),
        ],
      };

      expect(planToggle(node, 'p1', now)).toEqual([
        { id: 'p1', done: true, doneAt: now },
        { id: 'c1', done: true, doneAt: now },
        { id: 'c2', done: true, doneAt: now },
      ]);

      const doneNode: TodoNode = {
        ...makeTodo({ id: 'p1', done: true, doneAt: now }),
        children: [
          makeTodo({ id: 'c1', parentId: 'p1', done: true, doneAt: now }),
          makeTodo({ id: 'c2', parentId: 'p1', done: true, doneAt: now }),
        ],
      };
      expect(planToggle(doneNode, 'p1', now + 50)).toEqual([
        { id: 'p1', done: false, doneAt: null },
        { id: 'c1', done: false, doneAt: null },
        { id: 'c2', done: false, doneAt: null },
      ]);
    });

    it('toggles parent without sub-tasks', () => {
      const open: TodoNode = { ...makeTodo({ id: 'p1', done: false }), children: [] };
      expect(planToggle(open, 'p1', now)).toEqual([{ id: 'p1', done: true, doneAt: now }]);

      const done: TodoNode = { ...makeTodo({ id: 'p1', done: true, doneAt: now }), children: [] };
      expect(planToggle(done, 'p1', now + 1)).toEqual([{ id: 'p1', done: false, doneAt: null }]);
    });
  });

  describe('planAfterAddChild & planAfterDeleteChild', () => {
    const now = 5555;

    it('re-opens a done parent after adding a child and leaves open parent unchanged', () => {
      expect(planAfterAddChild(makeTodo({ id: 'p1', done: true, doneAt: 100 }), now)).toEqual([
        { id: 'p1', done: false, doneAt: null },
      ]);
      expect(planAfterAddChild(makeTodo({ id: 'p1', done: false }), now)).toEqual([]);
    });

    it('handles all cases for planAfterDeleteChild', () => {
      // Deleting the only open sub-task completes the parent
      const nodeCompletes: TodoNode = {
        ...makeTodo({ id: 'p1', done: false }),
        children: [
          makeTodo({ id: 'c1', parentId: 'p1', done: true, doneAt: 10 }),
          makeTodo({ id: 'c2', parentId: 'p1', done: false }),
        ],
      };
      expect(planAfterDeleteChild(nodeCompletes, 'c2', now)).toEqual([
        { id: 'p1', done: true, doneAt: now },
      ]);

      // Remaining has an open child and parent was done -> parent opens
      const nodeReopens: TodoNode = {
        ...makeTodo({ id: 'p1', done: true, doneAt: 10 }),
        children: [
          makeTodo({ id: 'c1', parentId: 'p1', done: true, doneAt: 10 }),
          makeTodo({ id: 'c2', parentId: 'p1', done: false }),
        ],
      };
      expect(planAfterDeleteChild(nodeReopens, 'c1', now)).toEqual([
        { id: 'p1', done: false, doneAt: null },
      ]);

      // No remaining children -> leave parent as-is
      const nodeEmpty: TodoNode = {
        ...makeTodo({ id: 'p1', done: false }),
        children: [makeTodo({ id: 'c1', parentId: 'p1', done: false })],
      };
      expect(planAfterDeleteChild(nodeEmpty, 'c1', now)).toEqual([]);
    });
  });

  describe('daySummary & formatCounts', () => {
    it('counts top-level items only using derived completion', () => {
      const nodes: TodoNode[] = [
        {
          ...makeTodo({ id: 'p1', done: false }),
          children: [makeTodo({ id: 'c1', parentId: 'p1', done: true })],
        },
        {
          ...makeTodo({ id: 'p2', done: false }),
          children: [
            makeTodo({ id: 'c2', parentId: 'p2', done: true }),
            makeTodo({ id: 'c3', parentId: 'p2', done: false }),
          ],
        },
        { ...makeTodo({ id: 'p3', done: true }), children: [] },
      ];
      expect(daySummary(nodes)).toEqual({ done: 2, left: 1, total: 3 });
    });

    it.each([
      [3, 2, '3 done · 2 left'],
      [3, 0, 'All 3 done'],
      [0, 0, ''],
      [0, 4, '0 done · 4 left'],
    ])('formatCounts(%i, %i) -> %s', (done, left, expected) => {
      expect(formatCounts(done, left)).toBe(expected);
    });
  });

  describe('validateTitle, limits, dayLabel & isPastDay', () => {
    it.each([
      ['', { ok: false, error: 'empty' }],
      ['   \n\t  ', { ok: false, error: 'empty' }],
      ['  AWS  ', { ok: true, value: 'AWS' }],
      ['a'.repeat(TODO_TITLE_MAX_LEN), { ok: true, value: 'a'.repeat(TODO_TITLE_MAX_LEN) }],
      ['a'.repeat(TODO_TITLE_MAX_LEN + 1), { ok: false, error: 'too_long' }],
    ])('validateTitle(%p)', (raw, expected) => {
      expect(validateTitle(raw)).toEqual(expected);
    });

    it('enforces exact limits at 50/51 and 30/31', () => {
      expect(MAX_TOP_LEVEL_PER_DAY).toBe(50);
      expect(MAX_SUBTASKS_PER_PARENT).toBe(30);
      expect(canAddTopLevel(49)).toBe(true);
      expect(canAddTopLevel(50)).toBe(false);
      expect(canAddTopLevel(51)).toBe(false);
      expect(canAddSubtask(29)).toBe(true);
      expect(canAddSubtask(30)).toBe(false);
      expect(canAddSubtask(31)).toBe(false);
    });

    it.each([
      ['2026-12-20', '2026-12-20', 'Today'],
      ['2026-12-19', '2026-12-20', 'Yesterday'],
      ['2026-12-31', '2027-01-01', 'Yesterday'],
      ['2026-02-28', '2026-03-01', 'Yesterday'],
      ['2026-12-14', '2026-12-20', 'Mon, 14 Dec'],
      ['2025-12-14', '2026-01-02', 'Sun, 14 Dec 2025'],
    ])('dayLabel(%s, %s) -> %s', (day, todayStr, expected) => {
      expect(dayLabel(day, todayStr)).toBe(expected);
    });

    it('validates real YYYY-MM-DD dates and detects past days', () => {
      expect(isValidDayString('2026-12-20')).toBe(true);
      expect(isValidDayString('2026-02-29')).toBe(false);
      expect(isValidDayString('2024-02-29')).toBe(true);
      expect(isValidDayString('2026-13-01')).toBe(false);
      expect(isPastDay('2026-12-19', '2026-12-20')).toBe(true);
      expect(isPastDay('2026-12-20', '2026-12-20')).toBe(false);
      expect(isPastDay('2026-12-21', '2026-12-20')).toBe(false);
    });
  });
});
