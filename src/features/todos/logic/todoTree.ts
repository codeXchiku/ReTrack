import type { Todo, TodoCounts, TodoNode, TodoPatch } from './types';

function compareTodos(a: Todo, b: Todo, aDone: boolean, bDone: boolean): number {
  if (aDone !== bDone) {
    return aDone ? 1 : -1;
  }
  if (a.sortOrder !== b.sortOrder) {
    return a.sortOrder - b.sortOrder;
  }
  if (a.createdAt !== b.createdAt) {
    return a.createdAt - b.createdAt;
  }
  return a.id.localeCompare(b.id);
}

/**
 * Derived completion state for a top-level to-do node.
 * When a node has sub-tasks, it is done iff every sub-task is done.
 */
export function isNodeDone(node: TodoNode): boolean {
  if (node.children.length > 0) {
    return node.children.every(child => child.done);
  }
  return node.done;
}

/**
 * Counts done, remaining, and total sub-tasks for a single node.
 */
export function childCounts(node: TodoNode): TodoCounts {
  const total = node.children.length;
  let done = 0;
  for (const child of node.children) {
    if (child.done) {
      done += 1;
    }
  }
  return {
    done,
    left: total - done,
    total,
  };
}

/**
 * Groups flat to-do rows into ordered two-level parent nodes.
 * - Unfinished items come before finished items, then by sortOrder and createdAt.
 * - Children whose parent is missing or not a top-level item are ignored safely.
 * - Does not mutate the input rows.
 */
export function buildTree(rows: readonly Todo[]): TodoNode[] {
  const parentMap = new Map<string, TodoNode>();

  for (const row of rows) {
    if (row.parentId === null) {
      parentMap.set(row.id, { ...row, children: [] });
    }
  }

  for (const row of rows) {
    if (row.parentId !== null) {
      const parent = parentMap.get(row.parentId);
      if (parent && row.day === parent.day) {
        parent.children.push({ ...row });
      }
    }
  }

  const nodes = Array.from(parentMap.values());
  for (const node of nodes) {
    node.children.sort((a, b) => compareTodos(a, b, a.done, b.done));
  }

  nodes.sort((a, b) => compareTodos(a, b, isNodeDone(a), isNodeDone(b)));
  return nodes;
}

/**
 * Plans the atomic done/doneAt patches for toggling either a parent or sub-task.
 * Never mutates the input node.
 */
export function planToggle(
  node: TodoNode,
  targetId: string,
  now: number,
): TodoPatch[] {
  if (targetId === node.id) {
    if (node.children.length > 0) {
      const nextDone = !isNodeDone(node);
      const nextDoneAt = nextDone ? now : null;
      return [
        { id: node.id, done: nextDone, doneAt: nextDoneAt },
        ...node.children.map(child => ({
          id: child.id,
          done: nextDone,
          doneAt: nextDoneAt,
        })),
      ];
    }
    const nextDone = !node.done;
    return [{ id: node.id, done: nextDone, doneAt: nextDone ? now : null }];
  }

  const targetChild = node.children.find(child => child.id === targetId);
  if (!targetChild) {
    return [];
  }

  const nextChildDone = !targetChild.done;
  const patches: TodoPatch[] = [
    {
      id: targetChild.id,
      done: nextChildDone,
      doneAt: nextChildDone ? now : null,
    },
  ];

  const allChildrenDoneAfter = node.children.every(child =>
    child.id === targetId ? nextChildDone : child.done,
  );

  if (allChildrenDoneAfter && !node.done) {
    patches.push({ id: node.id, done: true, doneAt: now });
  } else if (!allChildrenDoneAfter && node.done) {
    patches.push({ id: node.id, done: false, doneAt: null });
  }

  return patches;
}

/**
 * Plans parent state updates after adding a new open sub-task.
 */
export function planAfterAddChild(parent: Todo, _now: number): TodoPatch[] {
  if (parent.done) {
    return [{ id: parent.id, done: false, doneAt: null }];
  }
  return [];
}

/**
 * Plans parent state updates after deleting a sub-task.
 * If no sub-tasks remain, leaves the parent's current state unchanged.
 */
export function planAfterDeleteChild(
  node: TodoNode,
  deletedChildId: string,
  now: number,
): TodoPatch[] {
  const remaining = node.children.filter(child => child.id !== deletedChildId);
  if (remaining.length === 0) {
    return [];
  }

  const allRemainingDone = remaining.every(child => child.done);
  if (allRemainingDone && !node.done) {
    return [{ id: node.id, done: true, doneAt: now }];
  }
  if (!allRemainingDone && node.done) {
    return [{ id: node.id, done: false, doneAt: null }];
  }
  return [];
}

/**
 * Counts top-level completion totals for a day using derived node completion.
 */
export function daySummary(nodes: readonly TodoNode[]): TodoCounts {
  const total = nodes.length;
  let done = 0;
  for (const node of nodes) {
    if (isNodeDone(node)) {
      done += 1;
    }
  }
  return {
    done,
    left: total - done,
    total,
  };
}

/**
 * Formats completion counts cleanly for headers, cards, and chips.
 */
export function formatCounts(done: number, left: number): string {
  const safeDone = Math.max(0, Math.floor(done));
  const safeLeft = Math.max(0, Math.floor(left));

  if (safeLeft === 0 && safeDone === 0) {
    return '';
  }
  if (safeLeft === 0) {
    return `All ${safeDone} done`;
  }
  return `${safeDone} done · ${safeLeft} left`;
}
