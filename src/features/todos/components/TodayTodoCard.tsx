import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition, ReduceMotion } from 'react-native-reanimated';
import { spacing, useTheme } from '@/core/theme';
import { useToday } from '@/core/time';
import { Button, Card, Celebration, ProgressBar, Text } from '@/core/ui';
import { PlusIcon } from '@/core/ui/icons';
import { openTodoDay, openTodoEditor, openTodoHistory } from '../api/navigation';
import { useDayTodos } from '../hooks/useTodosHooks';
import { childCounts, formatCounts, isNodeDone } from '../logic/todoTree';
import {
  didCompleteAllToday,
  toggleTodoWithFeedback,
} from '../services/todoFeedback';
import { TodoCheckbox } from './TodoCheckbox';
import { TodoSkeleton } from './TodoSkeleton';

const HOME_PREVIEW_LIMIT = 3;
const rowLayoutAnimation = LinearTransition.duration(250).reduceMotion(
  ReduceMotion.System,
);

/**
 * Home dashboard slot widget showing today's top-level to-dos (up to 3),
 * direct checkboxes, quick-add trigger, History link, and celebration when all finish.
 */
export function TodayTodoCard(): React.JSX.Element {
  const { tokens } = useTheme();
  const todayStr = useToday();
  const { status, showSkeleton, tree, summary, refresh } = useDayTodos(todayStr);

  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [celebrateKey, setCelebrateKey] = useState<string | null>(null);
  const toggleLockRef = useRef(false);
  const prevLeftRef = useRef<number>(summary.left);
  const pendingCelebrateCheckRef = useRef(false);

  useEffect(() => {
    if (
      pendingCelebrateCheckRef.current &&
      didCompleteAllToday(true, prevLeftRef.current, summary)
    ) {
      setCelebrateKey(`todos-all-done-${todayStr}`);
    }
    pendingCelebrateCheckRef.current = false;
    prevLeftRef.current = summary.left;
  }, [summary, todayStr]);

  const handleToggle = async (id: string) => {
    if (toggleLockRef.current) {
      return;
    }
    toggleLockRef.current = true;
    setTogglingId(id);
    pendingCelebrateCheckRef.current = true;
    try {
      await toggleTodoWithFeedback({
        id,
        isToday: true,
        wasTopLevelLeftBefore: summary.left,
      });
    } finally {
      toggleLockRef.current = false;
      setTogglingId(null);
    }
  };

  const previewItems = tree.slice(0, HOME_PREVIEW_LIMIT);
  const allDone = summary.total > 0 && summary.left === 0;
  const headerCaption =
    summary.total > 0 ? `${summary.done} of ${summary.total} done` : null;

  return (
    <View style={styles.section}>
      {celebrateKey ? <Celebration runKey={celebrateKey} /> : null}

      <Card style={styles.card} accessibilityLabel="Today's to-dos card">
        <View style={styles.headerRow}>
          <View style={styles.titleCol}>
            <Text variant="heading" color="text" accessibilityRole="header">
              To-do · Today
            </Text>
            {headerCaption ? (
              <Text variant="caption" color="textMuted">
                {headerCaption}
              </Text>
            ) : null}
          </View>

          <View style={styles.headerActions}>
            <Pressable
              onPress={() => openTodoHistory()}
              accessibilityRole="button"
              accessibilityLabel="Open to-do history"
              style={({ pressed }) => [
                styles.historyBtn,
                { opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Text variant="caption" color="primary" style={styles.historyText}>
                History
              </Text>
            </Pressable>

            <Pressable
              onPress={() => openTodoEditor({ mode: 'create', day: todayStr })}
              accessibilityRole="button"
              accessibilityLabel="Add to-do for today"
              style={({ pressed }) => [
                styles.addIconBtn,
                {
                  backgroundColor: tokens.colors.surfaceAlt,
                  borderRadius: tokens.radii.pill,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <PlusIcon color={tokens.colors.primary} size={18} />
            </Pressable>
          </View>
        </View>

        {showSkeleton ? (
          <TodoSkeleton rows={2} />
        ) : status === 'error' ? (
          <View style={styles.stateBox}>
            <Text variant="caption" color="textMuted">
              Could not load today&apos;s to-dos.
            </Text>
            <Button
              title="Retry"
              variant="ghost"
              onPress={() => {
                refresh().catch(() => {});
              }}
              accessibilityLabel="Retry loading today's to-dos"
            />
          </View>
        ) : summary.total === 0 ? (
          <Pressable
            onPress={() => openTodoEditor({ mode: 'create', day: todayStr })}
            accessibilityRole="button"
            accessibilityLabel="Nothing planned today. Add your first to-do"
            style={styles.emptyBox}
          >
            <Text variant="body" color="textMuted" style={styles.emptyText}>
              Nothing planned today. Add your first to-do.
            </Text>
          </Pressable>
        ) : (
          <View style={styles.list}>
            {allDone ? (
              <Text
                variant="caption"
                color="success"
                style={styles.allDoneLine}
              >
                All done for today
              </Text>
            ) : null}

            {previewItems.map((node, index) => {
              const done = isNodeDone(node);
              const subCounts = childCounts(node);
              const hasSubs = subCounts.total > 0;
              const chipText = hasSubs
                ? formatCounts(subCounts.done, subCounts.left)
                : '';

              return (
                <Animated.View
                  key={node.id}
                  layout={rowLayoutAnimation}
                  style={[
                    styles.itemRow,
                    index > 0
                      ? {
                          borderTopWidth: StyleSheet.hairlineWidth,
                          borderTopColor: tokens.colors.border,
                        }
                      : undefined,
                  ]}
                >
                  <TodoCheckbox
                    checked={done}
                    onToggle={() => {
                      handleToggle(node.id).catch(() => {});
                    }}
                    disabled={togglingId === node.id}
                    size={20}
                    accessibilityLabel={
                      hasSubs
                        ? `${node.title}, ${subCounts.done} of ${subCounts.total} sub-tasks done`
                        : node.title
                    }
                  />

                  <Pressable
                    onPress={() => openTodoDay(todayStr)}
                    accessibilityRole="button"
                    accessibilityLabel={`Open today's to-dos at ${node.title}`}
                    style={styles.itemBody}
                  >
                    <View style={styles.itemTopLine}>
                      <Text
                        variant="body"
                        color={done ? 'textMuted' : 'text'}
                        numberOfLines={1}
                        style={[
                          styles.itemTitle,
                          done ? styles.strikeText : undefined,
                        ]}
                      >
                        {node.title}
                      </Text>

                      {chipText ? (
                        <View
                          style={[
                            styles.chip,
                            {
                              backgroundColor: tokens.colors.surfaceAlt,
                              borderRadius: tokens.radii.pill,
                            },
                          ]}
                        >
                          <Text variant="caption" color="textMuted">
                            {chipText}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {hasSubs ? (
                      <ProgressBar
                        progress={subCounts.done / subCounts.total}
                        color={done ? tokens.colors.success : tokens.colors.primary}
                        height={3}
                        style={styles.itemProgress}
                        accessibilityLabel={`${node.title} progress`}
                      />
                    ) : null}
                  </Pressable>
                </Animated.View>
              );
            })}

            {summary.total > HOME_PREVIEW_LIMIT ? (
              <Pressable
                onPress={() => openTodoDay(todayStr)}
                accessibilityRole="button"
                accessibilityLabel={`View all ${summary.total} to-dos`}
                style={({ pressed }) => [
                  styles.viewAllRow,
                  {
                    borderTopColor: tokens.colors.border,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Text variant="caption" color="primary" style={styles.viewAllText}>
                  View all ({summary.total})
                </Text>
              </Pressable>
            ) : null}
          </View>
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: spacing.xl,
  },
  card: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  titleCol: {
    flex: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  historyBtn: {
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  historyText: {
    fontWeight: '600',
  },
  addIconBtn: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stateBox: {
    paddingVertical: spacing.sm,
    alignItems: 'center',
    gap: spacing.xs,
  },
  emptyBox: {
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: spacing.xs,
  },
  emptyText: {
    lineHeight: 20,
  },
  list: {
    marginTop: spacing.xs,
  },
  allDoneLine: {
    fontWeight: '600',
    marginBottom: spacing.xs,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  itemBody: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: spacing.xs,
  },
  itemTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  itemTitle: {
    flex: 1,
    fontWeight: '500',
  },
  strikeText: {
    textDecorationLine: 'line-through',
  },
  chip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  itemProgress: {
    marginTop: spacing.xs,
  },
  viewAllRow: {
    minHeight: 44,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: spacing.xs,
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewAllText: {
    fontWeight: '600',
  },
});
