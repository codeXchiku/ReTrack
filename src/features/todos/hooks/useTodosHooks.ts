import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { eventBus } from '@/core/events';
import { type Clock, systemClock, useToday } from '@/core/time';
import {
  countPastDays,
  listDay,
  listPastDays,
  listPendingPastDays,
} from '../data/todosRepo';
import { buildTree, daySummary } from '../logic/todoTree';
import type { PastDaySummary, TodoCounts, TodoNode } from '../logic/types';

export type TodosLoadStatus = 'loading' | 'ready' | 'error';

const SKELETON_DELAY_MS = 200;
const HISTORY_PAGE_SIZE = 30;

export interface UseDayTodosResult {
  status: TodosLoadStatus;
  showSkeleton: boolean;
  tree: TodoNode[];
  summary: TodoCounts;
  refresh: () => Promise<void>;
}

/**
 * Reactive hook loading a day's 2-level to-do tree and top-level counts.
 * Reloads on `todos/changed`, `backup/restored`, foreground return, and calendar day changes.
 * Only sets `showSkeleton` if loading takes longer than 200 ms.
 */
export function useDayTodos(
  day: string,
  clock: Clock = systemClock,
): UseDayTodosResult {
  const currentToday = useToday(clock);
  const [status, setStatus] = useState<TodosLoadStatus>('loading');
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [tree, setTree] = useState<TodoNode[]>([]);
  const [summary, setSummary] = useState<TodoCounts>({ done: 0, left: 0, total: 0 });
  const hasLoadedOnceRef = useRef(false);
  const requestIdRef = useRef(0);

  const load = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    let skeletonTimer: ReturnType<typeof setTimeout> | null = null;

    if (!hasLoadedOnceRef.current) {
      setStatus('loading');
      skeletonTimer = setTimeout(() => {
        if (requestIdRef.current === reqId) {
          setShowSkeleton(true);
        }
      }, SKELETON_DELAY_MS);
    }

    try {
      const rows = await listDay(day);
      if (requestIdRef.current !== reqId) {
        return;
      }
      const nextTree = buildTree(rows);
      setTree(nextTree);
      setSummary(daySummary(nextTree));
      hasLoadedOnceRef.current = true;
      setStatus('ready');
    } catch {
      if (requestIdRef.current !== reqId) {
        return;
      }
      setStatus('error');
    } finally {
      if (skeletonTimer) {
        clearTimeout(skeletonTimer);
      }
      if (requestIdRef.current === reqId) {
        setShowSkeleton(false);
      }
    }
  }, [day]);

  useEffect(() => {
    hasLoadedOnceRef.current = false;
    load().catch(() => {});
  }, [load, currentToday]);

  useEffect(() => {
    const unsubChanged = eventBus.on('todos/changed', payload => {
      if (payload.day === day) {
        load().catch(() => {});
      }
    });
    const unsubBackup = eventBus.on('backup/restored', () => {
      load().catch(() => {});
    });
    const appSub = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') {
        load().catch(() => {});
      }
    });

    return () => {
      unsubChanged();
      unsubBackup();
      appSub.remove();
    };
  }, [day, load]);

  return {
    status,
    showSkeleton,
    tree,
    summary,
    refresh: load,
  };
}

export interface UsePendingPastDaysResult {
  status: TodosLoadStatus;
  showSkeleton: boolean;
  days: PastDaySummary[];
  hasAnyHistory: boolean;
  historyCount: number;
  refresh: () => Promise<void>;
}

/**
 * Loads past days with unfinished top-level items (newest first) plus total history count.
 */
export function usePendingPastDays(
  limit: number = 3,
  clock: Clock = systemClock,
): UsePendingPastDaysResult {
  const currentToday = useToday(clock);
  const [status, setStatus] = useState<TodosLoadStatus>('loading');
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [days, setDays] = useState<PastDaySummary[]>([]);
  const [historyCount, setHistoryCount] = useState(0);
  const hasLoadedOnceRef = useRef(false);
  const requestIdRef = useRef(0);

  const load = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    let skeletonTimer: ReturnType<typeof setTimeout> | null = null;

    if (!hasLoadedOnceRef.current) {
      setStatus('loading');
      skeletonTimer = setTimeout(() => {
        if (requestIdRef.current === reqId) {
          setShowSkeleton(true);
        }
      }, SKELETON_DELAY_MS);
    }

    try {
      const [pending, totalDays] = await Promise.all([
        listPendingPastDays(currentToday, limit),
        countPastDays(currentToday),
      ]);
      if (requestIdRef.current !== reqId) {
        return;
      }
      setDays(pending);
      setHistoryCount(totalDays);
      hasLoadedOnceRef.current = true;
      setStatus('ready');
    } catch {
      if (requestIdRef.current !== reqId) {
        return;
      }
      setStatus('error');
    } finally {
      if (skeletonTimer) {
        clearTimeout(skeletonTimer);
      }
      if (requestIdRef.current === reqId) {
        setShowSkeleton(false);
      }
    }
  }, [currentToday, limit]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  useEffect(() => {
    const unsubChanged = eventBus.on('todos/changed', () => {
      load().catch(() => {});
    });
    const unsubBackup = eventBus.on('backup/restored', () => {
      load().catch(() => {});
    });
    const appSub = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') {
        load().catch(() => {});
      }
    });

    return () => {
      unsubChanged();
      unsubBackup();
      appSub.remove();
    };
  }, [load]);

  return {
    status,
    showSkeleton,
    days,
    hasAnyHistory: historyCount > 0,
    historyCount,
    refresh: load,
  };
}

export interface UseHistoryDaysResult {
  status: TodosLoadStatus;
  showSkeleton: boolean;
  days: PastDaySummary[];
  hasMore: boolean;
  loadingMore: boolean;
  loadMore: () => Promise<void>;
  refresh: () => Promise<void>;
}

/**
 * Paginated hook loading all past days with to-dos, 30 days at a time.
 */
export function useHistoryDays(
  pageSize: number = HISTORY_PAGE_SIZE,
  clock: Clock = systemClock,
): UseHistoryDaysResult {
  const currentToday = useToday(clock);
  const [status, setStatus] = useState<TodosLoadStatus>('loading');
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [days, setDays] = useState<PastDaySummary[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const hasLoadedOnceRef = useRef(false);
  const requestIdRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const offsetRef = useRef(0);

  const loadInitial = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    let skeletonTimer: ReturnType<typeof setTimeout> | null = null;

    if (!hasLoadedOnceRef.current) {
      setStatus('loading');
      skeletonTimer = setTimeout(() => {
        if (requestIdRef.current === reqId) {
          setShowSkeleton(true);
        }
      }, SKELETON_DELAY_MS);
    }

    try {
      const targetLimit = Math.max(pageSize, offsetRef.current);
      const firstBatch = await listPastDays(currentToday, targetLimit, 0);
      if (requestIdRef.current !== reqId) {
        return;
      }
      setDays(firstBatch);
      offsetRef.current = firstBatch.length;
      setHasMore(firstBatch.length === targetLimit);
      hasLoadedOnceRef.current = true;
      setStatus('ready');
    } catch {
      if (requestIdRef.current !== reqId) {
        return;
      }
      setStatus('error');
    } finally {
      if (skeletonTimer) {
        clearTimeout(skeletonTimer);
      }
      if (requestIdRef.current === reqId) {
        setShowSkeleton(false);
      }
    }
  }, [currentToday, pageSize]);

  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current || !hasMore) {
      return;
    }
    loadingMoreRef.current = true;
    setLoadingMore(true);
    const reqId = requestIdRef.current;

    try {
      const nextBatch = await listPastDays(
        currentToday,
        pageSize,
        offsetRef.current,
      );
      if (requestIdRef.current !== reqId) {
        return;
      }
      setDays(prev => {
        const seen = new Set(prev.map(d => d.day));
        const merged = [...prev];
        for (const row of nextBatch) {
          if (!seen.has(row.day)) {
            merged.push(row);
          }
        }
        offsetRef.current = merged.length;
        return merged;
      });
      setHasMore(nextBatch.length === pageSize);
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [currentToday, hasMore, pageSize]);

  useEffect(() => {
    loadInitial().catch(() => {});
  }, [loadInitial]);

  useEffect(() => {
    const unsubChanged = eventBus.on('todos/changed', () => {
      loadInitial().catch(() => {});
    });
    const unsubBackup = eventBus.on('backup/restored', () => {
      loadInitial().catch(() => {});
    });
    const appSub = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') {
        loadInitial().catch(() => {});
      }
    });

    return () => {
      unsubChanged();
      unsubBackup();
      appSub.remove();
    };
  }, [loadInitial]);

  return {
    status,
    showSkeleton,
    days,
    hasMore,
    loadingMore,
    loadMore,
    refresh: loadInitial,
  };
}
