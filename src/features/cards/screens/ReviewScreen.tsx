import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  StyleSheet,
  View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { spacing, useTheme } from '@/core/theme';
import { endOfDay, startOfDay } from '@/core/time';
import { Button, Card, EmptyState, Screen, Text } from '@/core/ui';
import { CheckIcon } from '@/core/ui/icons';
import {
  countDue,
  countIntroducedSince,
  countNew,
  getNextDueAt,
} from '../data/cardsRepo';
import {
  formatNextDueText,
  formatReviewCountsSummary,
  previewCounts,
  type PreviewCountsResult,
} from '../logic/reviewQueue';
import { HOUR_MS } from '../logic/scheduler';
import { ReviewSession } from '../components/ReviewSession';
import { useCardsStore } from '../store/cardsStore';
import { useReviewSessionStore } from '../store/reviewSessionStore';

interface IdleOverview {
  counts: PreviewCountsResult;
  rawNewCount: number;
  nextDueText: string | null;
}

/**
 * Cards -> Review sub-tab: shows due/new overview ("X due - Y new"),
 * "Start review" CTA or "All caught up" empty state, and launches `ReviewSession` inline.
 */
export function ReviewScreen(): React.JSX.Element {
  const { tokens } = useTheme();
  const isFocused = useIsFocused();
  const cardsRevision = useCardsStore(s => s.revision);
  const sessionStatus = useReviewSessionStore(s => s.status);
  const begin = useReviewSessionStore(s => s.begin);
  const end = useReviewSessionStore(s => s.end);

  const [overview, setOverview] = useState<IdleOverview | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setError(null);
    try {
      const now = Date.now();
      const startMs = startOfDay(now);
      const endMs = endOfDay(now);
      const tomorrowEndMs = endOfDay(endMs + HOUR_MS);

      const [dueCount, newCount, introducedToday, nextDueAt] =
        await Promise.all([
          countDue(endMs),
          countNew(),
          countIntroducedSince(startMs),
          getNextDueAt(endMs),
        ]);

      const counts = previewCounts({
        dueCount,
        newCount,
        newIntroducedToday: introducedToday,
      });

      const nextDueText = formatNextDueText(
        nextDueAt,
        now,
        endMs,
        tomorrowEndMs,
      );

      setOverview({
        counts,
        rawNewCount: newCount,
        nextDueText,
      });
    } catch {
      setError('Unable to load your review queue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (sessionStatus === 'idle' && isFocused) {
      loadOverview().catch(() => {});
    }
  }, [sessionStatus, isFocused, cardsRevision, loadOverview]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', nextState => {
      if (nextState === 'active' && sessionStatus === 'idle') {
        loadOverview().catch(() => {});
      }
    });
    return () => {
      sub.remove();
    };
  }, [sessionStatus, loadOverview]);

  const handleStart = useCallback(() => {
    begin().catch(() => {});
  }, [begin]);

  const handleExitSession = useCallback(() => {
    end();
    loadOverview().catch(() => {});
  }, [end, loadOverview]);

  if (sessionStatus !== 'idle') {
    return (
      <Screen style={styles.screen} accessibilityLabel="Card Review Screen">
        <ReviewSession onExit={handleExitSession} />
      </Screen>
    );
  }

  if (loading && !overview) {
    return (
      <Screen style={styles.center} accessibilityLabel="Card Review Screen">
        <ActivityIndicator size="large" color={tokens.colors.primary} />
      </Screen>
    );
  }

  if (error && !overview) {
    return (
      <Screen style={styles.center} accessibilityLabel="Card Review Screen">
        <EmptyState
          title="Could not load review"
          message={error}
          actionLabel="Try again"
          onAction={() => {
            setLoading(true);
            loadOverview().catch(() => {});
          }}
        />
      </Screen>
    );
  }

  const counts = overview?.counts ?? { due: 0, newCards: 0, total: 0 };
  const rawNewCount = overview?.rawNewCount ?? 0;
  const nextDueText = overview?.nextDueText ?? null;
  const nothingToReview = counts.total === 0;
  const caughtUpMessage = nextDueText
    ? nextDueText
    : rawNewCount > 0
      ? 'Daily new card limit reached for today'
      : 'No cards scheduled right now';

  return (
    <Screen style={styles.idleRoot} accessibilityLabel="Card Review Screen">
      <View style={styles.idleContent}>
        <Text
          variant="title"
          color="text"
          accessibilityRole="header"
          style={styles.headline}
        >
          {formatReviewCountsSummary(counts.due, counts.newCards)}
        </Text>

        {nothingToReview ? (
          <Card style={styles.caughtUpCard}>
            <View
              style={[
                styles.caughtUpBadge,
                {
                  backgroundColor: tokens.colors.surfaceAlt,
                  borderRadius: tokens.radii.pill,
                },
              ]}
            >
              <CheckIcon
                size={28}
                color={tokens.colors.success}
                strokeWidth={2.5}
              />
            </View>
            <Text variant="heading" color="text" style={styles.caughtUpTitle}>
              All caught up
            </Text>
            <Text
              variant="body"
              color="textMuted"
              style={styles.caughtUpSubtitle}
            >
              {caughtUpMessage}
            </Text>
          </Card>
        ) : (
          <Card style={styles.readyCard}>
            <Text variant="body" color="textMuted" style={styles.readyText}>
              {counts.total === 1
                ? '1 card ready to review today'
                : `${counts.total} cards ready to review today`}
            </Text>
          </Card>
        )}

        <Button
          title="Start review"
          onPress={handleStart}
          disabled={nothingToReview}
          size="lg"
          accessibilityLabel={
            nothingToReview
              ? 'Start review, no cards due'
              : `Start review, ${counts.total} cards`
          }
          style={styles.startButton}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  idleRoot: {
    flex: 1,
    justifyContent: 'center',
  },
  idleContent: {
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: spacing.xl,
  },
  headline: {
    textAlign: 'center',
    marginBottom: spacing.xl,
  },
  caughtUpCard: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.xxl,
  },
  caughtUpBadge: {
    width: 56,
    height: 56,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  caughtUpTitle: {
    marginBottom: spacing.xs,
    textAlign: 'center',
  },
  caughtUpSubtitle: {
    textAlign: 'center',
  },
  readyCard: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.xxl,
  },
  readyText: {
    textAlign: 'center',
  },
  startButton: {
    width: '100%',
  },
});
