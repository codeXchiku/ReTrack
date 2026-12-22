import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition, ReduceMotion } from 'react-native-reanimated';
import { spacing, useTheme } from '@/core/theme';
import { Card, ProgressBar, Text } from '@/core/ui';
import { PlusIcon } from '@/core/ui/icons';
import { canAddSubtask } from '../logic/todoRules';
import { childCounts, formatCounts, isNodeDone } from '../logic/todoTree';
import type { Todo, TodoNode } from '../logic/types';
import { TodoCheckbox } from './TodoCheckbox';
import { TrashIcon } from './TrashIcon';

export interface TodoParentCardProps {
  node: TodoNode;
  isPastDay: boolean;
  busyId?: string | null;
  onToggle: (id: string) => void;
  onEdit: (todo: Todo) => void;
  onDelete: (todo: Todo, subTaskCount: number) => void;
  onAddSubtask: (parent: Todo) => void;
}

const layoutAnimation = LinearTransition.duration(250).reduceMotion(
  ReduceMotion.System,
);

/**
 * Two-level to-do card showing a top-level item, derived sub-task progress,
 * animated open/done reordering, inline sub-tasks, and add/delete controls.
 */
export const TodoParentCard = memo(function TodoParentCardComponent({
  node,
  isPastDay,
  busyId = null,
  onToggle,
  onEdit,
  onDelete,
  onAddSubtask,
}: TodoParentCardProps): React.JSX.Element {
  const { tokens } = useTheme();
  const done = isNodeDone(node);
  const subCounts = childCounts(node);
  const hasChildren = subCounts.total > 0;
  const countsLabel = hasChildren ? formatCounts(subCounts.done, subCounts.left) : '';
  const parentCheckboxLabel = hasChildren
    ? `${node.title}, ${subCounts.done} of ${subCounts.total} sub-tasks done`
    : node.title;
  const allowAddSubtask = !isPastDay && canAddSubtask(node.children.length);

  return (
    <Animated.View layout={layoutAnimation} style={styles.wrapper}>
      <Card style={styles.card}>
        <View style={styles.parentRow}>
          <TodoCheckbox
            checked={done}
            onToggle={() => onToggle(node.id)}
            disabled={busyId === node.id}
            accessibilityLabel={parentCheckboxLabel}
          />

          <Pressable
            onPress={() => onEdit(node)}
            accessibilityRole="button"
            accessibilityLabel={`Edit to-do ${node.title}`}
            style={styles.titlePressable}
          >
            <Text
              variant="body"
              color={done ? 'textMuted' : 'text'}
              style={[
                styles.parentTitle,
                done ? styles.strikeText : undefined,
              ]}
            >
              {node.title}
            </Text>
          </Pressable>

          {countsLabel ? (
            <View
              style={[
                styles.countPill,
                {
                  backgroundColor: tokens.colors.surfaceAlt,
                  borderRadius: tokens.radii.pill,
                },
              ]}
            >
              <Text variant="caption" color="textMuted">
                {countsLabel}
              </Text>
            </View>
          ) : null}

          <Pressable
            onPress={() => onDelete(node, node.children.length)}
            disabled={busyId === node.id}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${node.title}`}
            style={styles.iconButton}
          >
            <TrashIcon color={tokens.colors.textMuted} size={18} />
          </Pressable>
        </View>

        {hasChildren ? (
          <ProgressBar
            progress={subCounts.total > 0 ? subCounts.done / subCounts.total : 0}
            color={done ? tokens.colors.success : tokens.colors.primary}
            height={4}
            style={styles.progressBar}
            accessibilityLabel={`${node.title} sub-tasks progress`}
          />
        ) : null}

        {hasChildren ? (
          <View style={styles.childrenList}>
            {node.children.map(child => (
              <Animated.View
                key={child.id}
                layout={layoutAnimation}
                style={[
                  styles.childRow,
                  { borderTopColor: tokens.colors.border },
                ]}
              >
                <TodoCheckbox
                  checked={child.done}
                  onToggle={() => onToggle(child.id)}
                  disabled={busyId === child.id}
                  size={18}
                  accessibilityLabel={`${child.title}, sub-task of ${node.title}`}
                />
                <Pressable
                  onPress={() => onEdit(child)}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit sub-task ${child.title}`}
                  style={styles.titlePressable}
                >
                  <Text
                    variant="caption"
                    color={child.done ? 'textMuted' : 'text'}
                    style={[
                      styles.childTitle,
                      child.done ? styles.strikeText : undefined,
                    ]}
                  >
                    {child.title}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => onDelete(child, 0)}
                  disabled={busyId === child.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete sub-task ${child.title}`}
                  style={styles.iconButton}
                >
                  <TrashIcon color={tokens.colors.textMuted} size={16} />
                </Pressable>
              </Animated.View>
            ))}
          </View>
        ) : null}

        {allowAddSubtask ? (
          <Pressable
            onPress={() => onAddSubtask(node)}
            accessibilityRole="button"
            accessibilityLabel={`Add sub-task to ${node.title}`}
            style={({ pressed }) => [
              styles.addSubtaskRow,
              {
                borderTopColor: tokens.colors.border,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <PlusIcon color={tokens.colors.primary} size={16} />
            <Text variant="caption" color="primary" style={styles.addSubtaskText}>
              Add sub-task
            </Text>
          </Pressable>
        ) : null}
      </Card>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: spacing.md,
  },
  card: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  parentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  titlePressable: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
  },
  parentTitle: {
    fontWeight: '600',
  },
  strikeText: {
    textDecorationLine: 'line-through',
  },
  countPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  iconButton: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  progressBar: {
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
    marginHorizontal: spacing.sm,
  },
  childrenList: {
    marginTop: spacing.xs,
    paddingLeft: spacing.lg,
  },
  childRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  childTitle: {
    fontSize: 14,
  },
  addSubtaskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    marginTop: spacing.xs,
    paddingLeft: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
  },
  addSubtaskText: {
    fontWeight: '600',
  },
});
