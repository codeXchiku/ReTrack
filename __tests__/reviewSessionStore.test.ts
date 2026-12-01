import type { Db } from '@/core/db';
import {
  createReviewSessionStore,
  DAY_MS,
  getNextDueAt,
  RELEARN_MS,
  schedule,
  START_EASE,
  toSchedState,
  type Card,
  type RecordReviewInput,
  type ReviewSessionDeps,
} from '@/features/cards';

const BASE_NOW = 1_700_042_400_000; // mid-day

function makeCard(id: string, overrides: Partial<Card> = {}): Card {
  return {
    id,
    subjectId: 'subj_1',
    front: `Front ${id}`,
    back: `Back ${id}`,
    ease: START_EASE,
    intervalDays: 0,
    reps: 0,
    lapses: 0,
    dueAt: BASE_NOW - 10_000,
    introducedAt: null,
    lastReviewedAt: null,
    createdAt: BASE_NOW - 10_000,
    updatedAt: BASE_NOW - 10_000,
    ...overrides,
  };
}

function makeFakeDeps(overrides: Partial<ReviewSessionDeps> = {}) {
  let currentNow = BASE_NOW;
  const recorded: RecordReviewInput[] = [];
  const haptics: string[] = [];
  const toasts: Array<{ message: string; kind?: string }> = [];

  const deps: ReviewSessionDeps = {
    getDueCards: jest.fn(async () => []),
    getNewCards: jest.fn(async () => []),
    countIntroducedSince: jest.fn(async () => 0),
    recordReview: jest.fn(async (input: RecordReviewInput) => {
      recorded.push(input);
      return makeCard(input.cardId, {
        ease: input.next.ease,
        intervalDays: input.next.intervalDays,
        reps: input.next.reps,
        lapses: input.next.lapses,
        dueAt: input.next.dueAt,
        introducedAt: input.reviewedAt,
        lastReviewedAt: input.reviewedAt,
        updatedAt: input.reviewedAt,
      });
    }),
    haptic: kind => {
      haptics.push(kind);
    },
    showToast: (message, kind) => {
      toasts.push({ message, kind });
    },
    now: () => currentNow,
    ...overrides,
  };

  return {
    deps,
    recorded,
    haptics,
    toasts,
    setNow: (ms: number) => {
      currentNow = ms;
    },
  };
}

describe('reviewSessionStore', () => {
  it('begin() builds due-then-new queue with daily quota and flip/answer(easy) writes exact schedule result', async () => {
    const dueCard = makeCard('due_1', {
      introducedAt: BASE_NOW - 2 * DAY_MS,
      dueAt: BASE_NOW - DAY_MS,
      reps: 1,
      intervalDays: 1,
    });
    const newCards = Array.from({ length: 20 }, (_, i) =>
      makeCard(`new_${i}`, { createdAt: BASE_NOW - 1000 + i }),
    );

    const { deps, recorded, haptics } = makeFakeDeps({
      getDueCards: async () => [dueCard],
      getNewCards: async () => newCards,
      countIntroducedSince: async () => 0,
    });

    const store = createReviewSessionStore(deps);
    await store.getState().begin();

    const started = store.getState();
    expect(started.status).toBe('running');
    // 1 due + max 15 new = 16
    expect(started.queue).toHaveLength(16);
    expect(started.queue[0]?.id).toBe('due_1');
    expect(started.index).toBe(0);
    expect(started.flipped).toBe(false);

    // Flip and answer('easy') on first card
    store.getState().flip();
    expect(store.getState().flipped).toBe(true);

    const expectedSched = schedule(toSchedState(dueCard), 'easy', BASE_NOW);
    const ok = await store.getState().answer('easy');

    expect(ok).toBe(true);
    expect(haptics).toEqual(['light']);
    expect(recorded).toHaveLength(1);
    expect(recorded[0]).toEqual({
      cardId: 'due_1',
      rating: 'easy',
      reviewedAt: BASE_NOW,
      next: expectedSched,
      intervalBefore: 1,
    });

    const afterFirst = store.getState();
    expect(afterFirst.index).toBe(1);
    expect(afterFirst.flipped).toBe(false);
    expect(afterFirst.results).toEqual(['easy']);
    expect(afterFirst.status).toBe('running');
  });

  it('answer("forgot") requeues the updated card 5 positions later and completes after all are reviewed', async () => {
    const cards = Array.from({ length: 7 }, (_, i) =>
      makeCard(`c_${i}`, { createdAt: BASE_NOW - 1000 + i }),
    );
    const { deps, recorded, setNow } = makeFakeDeps({
      getNewCards: async () => cards,
    });

    const store = createReviewSessionStore(deps);
    await store.getState().begin();
    expect(store.getState().queue.map(c => c.id)).toEqual([
      'c_0',
      'c_1',
      'c_2',
      'c_3',
      'c_4',
      'c_5',
      'c_6',
    ]);

    store.getState().flip();
    const forgotOk = await store.getState().answer('forgot');
    expect(forgotOk).toBe(true);

    // Verify forgot dueAt (~10m later) and requeue position (offset +5)
    expect(recorded[0]?.next.dueAt).toBe(BASE_NOW + RELEARN_MS);
    expect(store.getState().queue.map(c => c.id)).toEqual([
      'c_0',
      'c_1',
      'c_2',
      'c_3',
      'c_4',
      'c_0',
      'c_5',
      'c_6',
    ]);
    // Requeued copy has updated state (introducedAt set)
    expect(store.getState().queue[5]?.introducedAt).toBe(BASE_NOW);
    expect(store.getState().index).toBe(1);

    // Answer the remaining 7 items cleanly -> done
    for (let i = 1; i < 8; i++) {
      setNow(BASE_NOW + i * 1000);
      store.getState().flip();
      await store.getState().answer('hard');
    }

    expect(store.getState().status).toBe('done');
    expect(store.getState().results).toEqual([
      'forgot',
      'hard',
      'hard',
      'hard',
      'hard',
      'hard',
      'hard',
      'hard',
    ]);
  });

  it('keeps the exact same card and shows toast when recordReview rejects', async () => {
    const c0 = makeCard('c_0');
    const c1 = makeCard('c_1');
    const { deps, haptics, toasts } = makeFakeDeps({
      getNewCards: async () => [c0, c1],
      recordReview: jest.fn(async () => {
        throw new Error('SQLITE_BUSY');
      }),
    });

    const store = createReviewSessionStore(deps);
    await store.getState().begin();
    store.getState().flip();

    const ok = await store.getState().answer('easy');

    expect(ok).toBe(false);
    expect(haptics).toEqual([]);
    expect(toasts).toEqual([
      { message: 'Could not save review', kind: 'error' },
    ]);
    const state = store.getState();
    expect(state.index).toBe(0);
    expect(state.flipped).toBe(true);
    expect(state.results).toEqual([]);
    expect(state.status).toBe('running');
    expect(state.isSubmitting).toBe(false);
  });

  it('respects begin({ limit }), finish(), and end() reset semantics', async () => {
    const cards = Array.from({ length: 8 }, (_, i) =>
      makeCard(`c_${i}`, { createdAt: BASE_NOW - 1000 + i }),
    );
    const { deps } = makeFakeDeps({ getNewCards: async () => cards });
    const store = createReviewSessionStore(deps);

    await store.getState().begin({ limit: 3 });
    expect(store.getState().queue).toHaveLength(3);
    expect(store.getState().status).toBe('running');

    store.getState().flip();
    await store.getState().answer('hard');
    expect(store.getState().results).toEqual(['hard']);

    store.getState().finish();
    expect(store.getState().status).toBe('done');
    expect(store.getState().results).toEqual(['hard']);

    store.getState().end();
    expect(store.getState()).toMatchObject({
      queue: [],
      index: 0,
      flipped: false,
      results: [],
      status: 'idle',
      isSubmitting: false,
    });
  });

  it('moves straight to done when queue is empty and handles begin error gracefully', async () => {
    const { deps: emptyDeps } = makeFakeDeps();
    const emptyStore = createReviewSessionStore(emptyDeps);
    await emptyStore.getState().begin();
    expect(emptyStore.getState().status).toBe('done');
    expect(emptyStore.getState().queue).toEqual([]);

    const { deps: failingDeps, toasts } = makeFakeDeps({
      getDueCards: async () => {
        throw new Error('DB read error');
      },
    });
    const failingStore = createReviewSessionStore(failingDeps);
    await failingStore.getState().begin();
    expect(failingStore.getState().status).toBe('idle');
    expect(toasts).toEqual([
      { message: 'Could not load review cards', kind: 'error' },
    ]);
  });
});

describe('getNextDueAt()', () => {
  it('returns the earliest due_at strictly after afterMs or null when absent', async () => {
    const expectedTs = BASE_NOW + DAY_MS;
    const mockDb: Db = {
      exec: jest.fn(async () => {}),
      query: jest.fn(async () => []),
      queryOne: jest.fn(async () => ({ nextDueAt: expectedTs })) as Db['queryOne'],
      transaction: jest.fn(async fn => fn(mockDb)) as Db['transaction'],
    };

    const result = await getNextDueAt(BASE_NOW, mockDb);
    expect(result).toBe(expectedTs);
    expect(mockDb.queryOne).toHaveBeenCalledWith(
      expect.stringContaining('MIN(due_at)'),
      [BASE_NOW],
    );

    const nullDb: Db = {
      ...mockDb,
      queryOne: jest.fn(async () => ({ nextDueAt: null })) as Db['queryOne'],
    };
    expect(await getNextDueAt(BASE_NOW, nullDb)).toBeNull();
  });
});
