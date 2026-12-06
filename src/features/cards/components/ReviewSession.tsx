import React, {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { spacing, useTheme } from '@/core/theme';
import { Button, ProgressBar, Text } from '@/core/ui';
import { useSubjects } from '@/features/subjects';
import { toSchedState } from '../logic/reviewQueue';
import { previewIntervals } from '../logic/scheduler';
import type { Rating } from '../logic/types';
import { useReviewSessionStore } from '../store/reviewSessionStore';
import { ReviewFlipCard } from './ReviewFlipCard';
import { ReviewSummaryView } from './ReviewSummaryView';

export type ReviewSessionProps = {
  limit?: number;
  onExit: () => void;
  header?: ReactNode;
};

const POST_FLIP_LOCK_MS = 250;

/**
 * Reusable flashcard review session UI backed by `useReviewSessionStore`.
 * Supports an optional `limit` and custom `header` slot (used by both ReviewScreen and Break Quick Review).
 */
export function ReviewSession({
  limit,
  onExit,
  header,
}: ReviewSessionProps): React.JSX.Element {
  const { tokens, isDark } = useTheme();
  const subjects = useSubjects();

  const queue = useReviewSessionStore(s => s.queue);
  const index = useReviewSessionStore(s => s.index);
  const flipped = useReviewSessionStore(s => s.flipped);
  const results = useReviewSessionStore(s => s.results);
  const status = useReviewSessionStore(s => s.status);
  const isSubmitting = useReviewSessionStore(s => s.isSubmitting);
  const begin = useReviewSessionStore(s => s.begin);
  const flip = useReviewSessionStore(s => s.flip);
  const answer = useReviewSessionStore(s => s.answer);
  const finish = useReviewSessionStore(s => s.finish);
  const end = useReviewSessionStore(s => s.end);

  const [buttonsReady, setButtonsReady] = useState(false);
  const lockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isExitingRef = useRef(false);

  useEffect(() => {
    if (status === 'idle') {
      begin(limit !== undefined ? { limit } : undefined).catch(() => {});
    }
  }, [status, begin, limit]);

  useEffect(() => {
    if (lockTimerRef.current) {
      clearTimeout(lockTimerRef.current);
      lockTimerRef.current = null;
    }

    if (!flipped) {
      setButtonsReady(false);
      return;
    }

    setButtonsReady(false);
    lockTimerRef.current = setTimeout(() => {
      setButtonsReady(true);
      lockTimerRef.current = null;
    }, POST_FLIP_LOCK_MS);

    return () => {
      if (lockTimerRef.current) {
        clearTimeout(lockTimerRef.current);
        lockTimerRef.current = null;
      }
    };
  }, [flipped, index]);

  const subjectById = useMemo(() => {
    const map = new Map<string, { name: string; color: string }>();
    for (const subj of subjects) {
      map.set(subj.id, { name: subj.name, color: subj.color });
    }
    return map;
  }, [subjects]);

  const currentCard = queue[index] ?? null;

  const intervals = useMemo(() => {
    if (!currentCard) {
      return { forgot: '10m', hard: '1d', easy: '3d' };
    }
    return previewIntervals(toSchedState(currentCard), Date.now());
  }, [currentCard]);

  const handleEndPress = useCallback(() => {
    if (isExitingRef.current) {
      return;
    }
    if (results.length > 0 && status !== 'done') {
      finish();
      return;
    }
    isExitingRef.current = true;
    end();
    onExit();
  }, [results.length, status, finish, end, onExit]);

  const handleDonePress = useCallback(() => {
    if (isExitingRef.current) {
      return;
    }
    isExitingRef.current = true;
    end();
    onExit();
  }, [end, onExit]);

  const handleAnswer = useCallback(
    (rating: Rating) => {
      if (!buttonsReady || isSubmitting) {
        return;
      }
      answer(rating).catch(() => {});
    },
    [buttonsReady, isSubmitting, answer],
  );

  const total = queue.length;
  const reviewed = Math.min(index, total);
  const remaining = Math.max(0, total - index);
  const progress = total > 0 ? reviewed / total : 0;

  if (status === 'done') {
    return <ReviewSummaryView results={results} onDone={handleDonePress} />;
  }

  const lightButtonTextColor = isDark
    ? tokens.colors.text
    : tokens.colors.surface;
  const ratingDisabled = !buttonsReady || isSubmitting;

  const currentSubject = currentCard
    ? subjectById.get(currentCard.subjectId)
    : undefined;
  const subjectName = currentSubject?.name ?? 'Subject';
  const subjectColor = currentSubject?.color ?? tokens.colors.accent;

  return (
    <View style={styles.root} accessibilityLabel="Review session">
      {header && <View style={styles.headerSlot}>{header}</View>}

      <View style={styles.topBar}>
        <View style={styles.progressColumn}>
          <View style={styles.progressLabelRow}>
            <Text variant="caption" color="textMuted">
              {remaining} left
            </Text>
          </View>
          <ProgressBar
            progress={progress}
            accessibilityLabel={`${reviewed} of ${total} reviewed`}
          />
        </View>

        <Pressable
          onPress={handleEndPress}
          accessibilityRole="button"
          accessibilityLabel="End review session"
          style={styles.endButton}
        >
          <Text variant="body" color="textMuted" style={styles.endButtonText}>
            End
          </Text>
        </Pressable>
      </View>

      {status === 'loading' || status === 'idle' || !currentCard ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={tokens.colors.primary} />
        </View>
      ) : (
        <>
          <View style={styles.cardWrapper}>
            <ReviewFlipCard
              key={`${currentCard.id}-${index}`}
              card={currentCard}
              subjectName={subjectName}
              subjectColor={subjectColor}
              flipped={flipped}
              onFlip={flip}
            />
          </View>

          <View style={styles.actionsContainer}>
            {!flipped ? (
              <Button
                title="Show answer"
                onPress={flip}
                size="lg"
                accessibilityLabel="Show answer"
                style={styles.showAnswerButton}
              />
            ) : (
              <View style={styles.ratingRow}>
                {(
                  [
                    {
                      rating: 'forgot' as const,
                      label: 'Forgot',
                      bg: tokens.colors.danger,
                      fg: lightButtonTextColor,
                      interval: intervals.forgot,
                    },
                    {
                      rating: 'hard' as const,
                      label: 'Hard',
                      bg: tokens.colors.primary,
                      fg: tokens.colors.onPrimary,
                      interval: intervals.hard,
                    },
                    {
                      rating: 'easy' as const,
                      label: 'Easy',
                      bg: tokens.colors.success,
                      fg: lightButtonTextColor,
                      interval: intervals.easy,
                    },
                  ] as const
                ).map(item => (
                  <Pressable
                    key={item.rating}
                    onPress={() => handleAnswer(item.rating)}
                    disabled={ratingDisabled}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.label}, next review in ${item.interval}`}
                    accessibilityState={{ disabled: ratingDisabled }}
                    style={({ pressed }) => [
                      styles.ratingButton,
                      {
                        backgroundColor: item.bg,
                        borderRadius: tokens.radii.md,
                      },
                      ratingDisabled && styles.ratingDisabled,
                      pressed && !ratingDisabled && styles.ratingPressed,
                    ]}
                  >
                    <Text
                      variant="heading"
                      style={[styles.ratingTitle, { color: item.fg }]}
                    >
                      {item.label}
                    </Text>
                    <Text
                      variant="caption"
                      style={[styles.ratingCaption, { color: item.fg }]}
                    >
                      next: {item.interval}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
  },
  headerSlot: {
    marginBottom: spacing.sm,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  progressColumn: {
    flex: 1,
    marginRight: spacing.md,
  },
  progressLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  endButton: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingHorizontal: spacing.xs,
  },
  endButtonText: {
    fontWeight: '600',
  },
  loadingBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  actionsContainer: {
    minHeight: 68,
    justifyContent: 'center',
  },
  showAnswerButton: {
    width: '100%',
  },
  ratingRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  ratingButton: {
    flex: 1,
    minHeight: 60,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ratingTitle: {
    fontWeight: '700',
  },
  ratingCaption: {
    marginTop: spacing.xs,
    opacity: 0.9,
  },
  ratingDisabled: {
    opacity: 0.5,
  },
  ratingPressed: {
    opacity: 0.85,
  },
});
