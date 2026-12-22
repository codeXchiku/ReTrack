import { type Db, getDb } from '@/core/db';
import { eventBus } from '@/core/events';
import { addDays, today } from '@/core/time';
import { createId } from '@/core/utils';

function assertDevMode(): void {
  if (typeof __DEV__ !== 'undefined' && !__DEV__) {
    throw new Error('Todos dev helpers cannot run in release builds');
  }
}

interface DevTodoSeedSpec {
  title: string;
  done?: boolean;
  children?: { title: string; done: boolean }[];
}

async function insertDaySeed(
  tx: Db,
  day: string,
  specs: readonly DevTodoSeedSpec[],
  now: number,
): Promise<void> {
  await tx.exec('DELETE FROM todos WHERE day = ?;', [day]);

  for (let i = 0; i < specs.length; i += 1) {
    const spec = specs[i]!;
    const parentId = createId();
    const children = spec.children ?? [];
    const parentDone =
      children.length > 0
        ? children.every(c => c.done)
        : Boolean(spec.done);
    const parentDoneAt = parentDone ? now - (i + 1) * 60_000 : null;

    await tx.exec(
      `INSERT INTO todos (id, parent_id, day, title, done, done_at, sort_order, created_at, updated_at)
       VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?);`,
      [parentId, day, spec.title, parentDone ? 1 : 0, parentDoneAt, i, now + i, now + i],
    );

    for (let j = 0; j < children.length; j += 1) {
      const child = children[j]!;
      await tx.exec(
        `INSERT INTO todos (id, parent_id, day, title, done, done_at, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          createId(),
          parentId,
          day,
          child.title,
          child.done ? 1 : 0,
          child.done ? now - (j + 1) * 30_000 : null,
          j,
          now + i * 10 + j,
          now + i * 10 + j,
        ],
      );
    }
  }
}

/**
 * DEV-only: seeds Yesterday with 3 top-level items (two with sub-tasks, partly done).
 */
export async function seedYesterdayTodosDev(now: number = Date.now()): Promise<string> {
  assertDevMode();
  const yesterday = addDays(today(now), -1);
  const db = getDb();

  await db.transaction(async tx => {
    await insertDaySeed(
      tx,
      yesterday,
      [
        {
          title: 'AWS Architecture Review',
          children: [
            { title: 'EC2 Auto Scaling', done: true },
            { title: 'IAM Policies', done: false },
          ],
        },
        {
          title: 'Physics Mock Paper',
          children: [
            { title: 'Mechanics Q1-Q15', done: true },
            { title: 'Optics Q16-Q30', done: false },
            { title: 'Error Review', done: false },
          ],
        },
        {
          title: 'Revise Formulas Sheet',
          done: true,
        },
      ],
      now,
    );
  });

  eventBus.emit('todos/changed', { day: yesterday });
  return yesterday;
}

/**
 * DEV-only: seeds a day 3 days ago with partial completion.
 */
export async function seedThreeDaysAgoTodosDev(now: number = Date.now()): Promise<string> {
  assertDevMode();
  const day = addDays(today(now), -3);
  const db = getDb();

  await db.transaction(async tx => {
    await insertDaySeed(
      tx,
      day,
      [
        {
          title: 'Chemistry Notes Summary',
          children: [
            { title: 'Thermodynamics', done: true },
            { title: 'Electrochemistry', done: false },
          ],
        },
        {
          title: 'Practice 25 Flashcards',
          done: false,
        },
      ],
      now,
    );
  });

  eventBus.emit('todos/changed', { day });
  return day;
}

/**
 * DEV-only: seeds 40 consecutive past days of to-do history (alternating done & open).
 */
export async function seedFortyDaysHistoryDev(now: number = Date.now()): Promise<number> {
  assertDevMode();
  const todayStr = today(now);
  const db = getDb();

  await db.transaction(async tx => {
    for (let offset = 1; offset <= 40; offset += 1) {
      const day = addDays(todayStr, -offset);
      const isEven = offset % 2 === 0;
      await insertDaySeed(
        tx,
        day,
        [
          {
            title: `Study Block ${offset}`,
            children: [
              { title: `Topic ${offset}.1`, done: true },
              { title: `Topic ${offset}.2`, done: isEven },
            ],
          },
          {
            title: `Daily Recall #${offset}`,
            done: true,
          },
        ],
        now - offset * 86_400_000,
      );
    }
  });

  eventBus.emit('todos/changed', { day: todayStr });
  return 40;
}

/**
 * DEV-only: clears every to-do row across all days.
 */
export async function clearAllTodosDev(now: number = Date.now()): Promise<void> {
  assertDevMode();
  const db = getDb();
  await db.transaction(async tx => {
    await tx.exec('DELETE FROM todos;');
  });
  eventBus.emit('todos/changed', { day: today(now) });
}
