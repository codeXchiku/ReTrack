import { eventBus } from '@/core/events';
import { addDays, today } from '@/core/time';
import { clearAllCards, useCardsStore } from '@/features/cards';
import {
  clearSessions,
  insertSession,
  useSessionsStore,
} from '@/features/sessions';
import { subjectColors, useSubjectsStore } from '@/features/subjects';

export interface StatsSeedScheduleEntry {
  daysAgo: number;
  subjectSlot: number | null;
  secs: number;
}

const DEFAULT_SEED_SUBJECTS = [
  'Maths',
  'Physics',
  'Chemistry',
  'Biology',
  'History',
] as const;

/**
 * Deterministic 30-day schedule (daysAgo 0..29).
 * Qualifying days (>= 600s): 0..2 (currentStreak = 3), 4..9 (bestStreak = 6),
 * 11..14, 16..18, 20..22, 24..26, 28..29.
 * Total sessions: 27, Total focused secs: 36120 (10h 2m).
 */
export const STATS_SEED_SCHEDULE: readonly StatsSeedScheduleEntry[] = [
  { daysAgo: 0, subjectSlot: 0, secs: 1800 },
  { daysAgo: 1, subjectSlot: 1, secs: 2400 },
  { daysAgo: 2, subjectSlot: 2, secs: 1200 },
  { daysAgo: 3, subjectSlot: 3, secs: 300 },
  { daysAgo: 4, subjectSlot: 4, secs: 1500 },
  { daysAgo: 5, subjectSlot: null, secs: 900 },
  { daysAgo: 6, subjectSlot: 0, secs: 1800 },
  { daysAgo: 7, subjectSlot: 1, secs: 1200 },
  { daysAgo: 8, subjectSlot: 2, secs: 1500 },
  { daysAgo: 9, subjectSlot: 3, secs: 600 },
  { daysAgo: 10, subjectSlot: null, secs: 0 },
  { daysAgo: 11, subjectSlot: 4, secs: 1200 },
  { daysAgo: 12, subjectSlot: 0, secs: 1800 },
  { daysAgo: 13, subjectSlot: 1, secs: 900 },
  { daysAgo: 14, subjectSlot: 2, secs: 1500 },
  { daysAgo: 15, subjectSlot: 3, secs: 480 },
  { daysAgo: 16, subjectSlot: 4, secs: 2400 },
  { daysAgo: 17, subjectSlot: 0, secs: 1200 },
  { daysAgo: 18, subjectSlot: 1, secs: 1800 },
  { daysAgo: 19, subjectSlot: null, secs: 0 },
  { daysAgo: 20, subjectSlot: 2, secs: 1500 },
  { daysAgo: 21, subjectSlot: 3, secs: 900 },
  { daysAgo: 22, subjectSlot: 4, secs: 1200 },
  { daysAgo: 23, subjectSlot: null, secs: 540 },
  { daysAgo: 24, subjectSlot: 0, secs: 1800 },
  { daysAgo: 25, subjectSlot: 1, secs: 2100 },
  { daysAgo: 26, subjectSlot: 2, secs: 1200 },
  { daysAgo: 27, subjectSlot: null, secs: 0 },
  { daysAgo: 28, subjectSlot: 3, secs: 900 },
  { daysAgo: 29, subjectSlot: 4, secs: 1500 },
];

/**
 * Throws immediately outside `__DEV__` so dev seed helpers never execute in release builds.
 */
export function assertDevEnvironment(): void {
  if (typeof __DEV__ === 'undefined' || !__DEV__) {
    throw new Error(
      'Stats seed helper is dev-only and disabled in release builds.',
    );
  }
}

function localNoonMs(dayStr: string): number {
  const [y, m, d] = dayStr.split('-').map(Number);
  return new Date(y!, m! - 1, d!, 12, 0, 0, 0).getTime();
}

export interface SeedStatsResult {
  sessionsInserted: number;
  totalSeededSecs: number;
  subjectNames: string[];
}

/**
 * Seeds 30 days of deterministic fake focus sessions into SQLite (dev-only).
 */
export async function seedStatsSessions(
  nowMs: number = Date.now(),
): Promise<SeedStatsResult> {
  assertDevEnvironment();

  const subjectsStore = useSubjectsStore.getState();
  if (subjectsStore.status === 'idle') {
    await subjectsStore.load();
  }

  let subjects = [...useSubjectsStore.getState().subjects];
  let idx = 0;
  while (subjects.length < 5 && idx < DEFAULT_SEED_SUBJECTS.length) {
    const candidateName = DEFAULT_SEED_SUBJECTS[idx]!;
    const exists = subjects.some(
      s => s.name.toLowerCase() === candidateName.toLowerCase(),
    );
    if (!exists) {
      const color = subjectColors[idx % subjectColors.length]!.color;
      const created = await useSubjectsStore
        .getState()
        .add({ name: candidateName, color });
      if (created.ok) {
        subjects = [...useSubjectsStore.getState().subjects];
      }
    }
    idx += 1;
  }

  const slotSubjects = subjects.slice(0, 5);
  await clearSessions();

  const todayStr = today(nowMs);
  let sessionsInserted = 0;
  let totalSeededSecs = 0;
  let lastSessionId = '';
  let lastDay = todayStr;

  for (const entry of STATS_SEED_SCHEDULE) {
    if (entry.secs <= 0) {
      continue;
    }

    const day = addDays(todayStr, -entry.daysAgo);
    const subjectId =
      entry.subjectSlot === null
        ? null
        : (slotSubjects[entry.subjectSlot % slotSubjects.length]?.id ?? null);
    const endedAt = localNoonMs(day);
    const startedAt = endedAt - entry.secs * 1000;
    const id = `seed_stats_d${entry.daysAgo}`;

    await insertSession({
      id,
      subject_id: subjectId,
      mode: 'countdown',
      planned_secs: entry.secs,
      focused_secs: entry.secs,
      started_at: startedAt,
      ended_at: endedAt,
      day,
      finished: 1,
    });

    sessionsInserted += 1;
    totalSeededSecs += entry.secs;
    lastSessionId = id;
    lastDay = day;
  }

  await useSessionsStore.getState().refresh();
  if (lastSessionId) {
    eventBus.emit('sessions/saved', { sessionId: lastSessionId, day: lastDay });
  }

  return {
    sessionsInserted,
    totalSeededSecs,
    subjectNames: slotSubjects.map(s => s.name),
  };
}

/**
 * Clears all sessions and card reviews/cards for empty-state verification (dev-only).
 */
export async function clearStatsTestData(): Promise<void> {
  assertDevEnvironment();
  await clearSessions();
  await clearAllCards();
  await Promise.all([
    useSessionsStore.getState().refresh(),
    useCardsStore.getState().refresh(),
  ]);
}
