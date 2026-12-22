import type { RouteProp } from '@react-navigation/native';
import { useNavigation, useRoute } from '@react-navigation/native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing, useTheme } from '@/core/theme';
import { useToday } from '@/core/time';
import {
  Button,
  Celebration,
  EmptyState,
  ProgressBar,
  Screen,
  Text,
  showToast,
} from '@/core/ui';
import { ChevronIcon, PlusIcon } from '@/core/ui/icons';
import { openTodoEditor } from '../api/navigation';
import { TodoComposer } from '../components/TodoComposer';
import { TodoParentCard } from '../components/TodoParentCard';
import { TodoSkeleton } from '../components/TodoSkeleton';
import { TrashIcon } from '../components/TrashIcon';
import { addTodo } from '../data/todosRepo';
import { useDayTodos } from '../hooks/useTodosHooks';
import { dayLabel, isPastDay } from '../logic/todoRules';
import { formatCounts } from '../logic/todoTree';
import type { Todo, TodoNode } from '../logic/types';
import {
  confirmAndDeleteDay,
  confirmAndDeleteTodo,
  didCompleteAllToday,
  formatTodoRepoError,
  toggleTodoWithFeedback,
} from '../services/todoFeedback';

type TodoDayParamList = {
  TodoDay: { day?: string } | undefined;
};

/**
 * Full-screen day view for managing today's or an earlier day's 2-level to-dos.
 */
export function TodoDayScreen(): React.JSX.Element {
  const { tokens, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute<RouteProp<TodoDayParamList, 'TodoDay'>>();
  const currentToday = useToday();

  const day = route.params?.day ?? currentToday;
  const past = isPastDay(day, currentToday);
  const label = dayLabel(day, currentToday);

  const { status, showSkeleton, tree, summary, refresh } = useDayTodos(day);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [deletingDay, setDeletingDay] = useState(false);
  const [celebrateKey, setCelebrateKey] = useState<string | null>(null);

  const actionLockRef = useRef(false);
  const prevLeftRef = useRef(summary.left);
  const pendingCelebrateCheckRef = useRef(false);

  useEffect(() => {
    if (
      pendingCelebrateCheckRef.current &&
      didCompleteAllToday(!past, prevLeftRef.current, summary)
    ) {
      setCelebrateKey(`todos-all-done-${day}`);
    }
    pendingCelebrateCheckRef.current = false;
    prevLeftRef.current = summary.left;
  }, [day, past, summary]);

  const handleGoBack = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  const handleOpenCreateTop = useCallback(() => {
    if (past) {
      return;
    }
    openTodoEditor({ mode: 'create', day });
  }, [day, past]);

  const handleAddFromComposer = useCallback(
    async (title: string): Promise<boolean> => {
      const res = await addTodo({ day, parentId: null, title });
      if (!res.ok) {
        showToast(formatTodoRepoError(res.error, false), 'error');
        return false;
      }
      return true;
    },
    [day],
  );

  const handleToggle = useCallback(
    async (id: string) => {
      if (actionLockRef.current) {
        return;
      }
      actionLockRef.current = true;
      setBusyId(id);
      pendingCelebrateCheckRef.current = !past;
      try {
        await toggleTodoWithFeedback({
          id,
          isToday: !past,
          wasTopLevelLeftBefore: summary.left,
        });
      } finally {
        actionLockRef.current = false;
        setBusyId(null);
      }
    },
    [past, summary.left],
  );

  const handleEdit = useCallback((todo: Todo) => {
    openTodoEditor({ mode: 'edit', id: todo.id });
  }, []);

  const handleAddSubtask = useCallback(
    (parent: Todo) => {
      if (past) {
        return;
      }
      openTodoEditor({
        mode: 'create',
        day,
        parentId: parent.id,
        parentTitle: parent.title,
      });
    },
    [day, past],
  );

  const handleDeleteTodo = useCallback(
    async (todo: Todo, subTaskCount: number) => {
      if (actionLockRef.current) {
        return;
      }
      actionLockRef.current = true;
      setBusyId(todo.id);
      try {
        await confirmAndDeleteTodo(todo, subTaskCount);
      } finally {
        actionLockRef.current = false;
        setBusyId(null);
      }
    },
    [],
  );

  const handleDeleteDay = useCallback(async () => {
    if (actionLockRef.current || summary.total === 0) {
      return;
    }
    actionLockRef.current = true;
    setDeletingDay(true);
    try {
      const deleted = await confirmAndDeleteDay(
        { day, total: summary.total },
        label,
      );
      if (deleted) {
        navigation.goBack();
      }
    } finally {
      actionLockRef.current = false;
      setDeletingDay(false);
    }
  }, [day, label, navigation, summary.total]);

  const countsText = formatCounts(summary.done, summary.left);
  const progress = summary.total > 0 ? summary.done / summary.total : 0;

  const renderItem = useCallback(
    ({ item }: { item: TodoNode }) => (
      <TodoParentCard
        node={item}
        isPastDay={past}
        busyId={busyId}
        onToggle={handleToggle}
        onEdit={handleEdit}
        onDelete={handleDeleteTodo}
        onAddSubtask={handleAddSubtask}
      />
    ),
    [busyId, handleAddSubtask, handleDeleteTodo, handleEdit, handleToggle, past],
  );

  const keyExtractor = useCallback((item: TodoNode) => item.id, []);

  return (
    <Screen accessibilityLabel={`${label} to-dos screen`}>
      {celebrateKey ? <Celebration runKey={celebrateKey} /> : null}

      <View
        style={[
          styles.header,
          { borderBottomColor: tokens.colors.border },
        ]}
      >
        <Pressable
          onPress={handleGoBack}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={spacing.xs}
          style={styles.headerSideButton}
        >
          <ChevronIcon
            direction="left"
            size={24}
            color={isDark ? tokens.colors.primary : tokens.colors.text}
          />
        </Pressable>

        <View style={styles.headerCenter}>
          <Text variant="title" color="text" accessibilityRole="header">
            {label}
          </Text>
          {countsText ? (
            <Text variant="caption" color="textMuted" style={styles.countsLabel}>
              {countsText}
            </Text>
          ) : null}
        </View>

        {!past ? (
          <Pressable
            onPress={handleOpenCreateTop}
            accessibilityRole="button"
            accessibilityLabel="Add to-do"
            hitSlop={spacing.xs}
            style={styles.headerSideButton}
          >
            <PlusIcon size={22} color={tokens.colors.primary} />
          </Pressable>
        ) : summary.total > 0 ? (
          <Pressable
            onPress={handleDeleteDay}
            disabled={deletingDay}
            accessibilityRole="button"
            accessibilityLabel={`Delete all to-dos from ${label}`}
            hitSlop={spacing.xs}
            style={styles.headerSideButton}
          >
            <TrashIcon size={20} color={tokens.colors.danger} />
          </Pressable>
        ) : (
          <View style={styles.headerSideButton} />
        )}
      </View>

      {summary.total > 0 ? (
        <View style={styles.progressWrap}>
          <ProgressBar
            progress={progress}
            height={4}
            color={summary.left === 0 ? tokens.colors.success : tokens.colors.primary}
          />
        </View>
      ) : null}

      {past && summary.total > 0 ? (
        <View
          style={[
            styles.pastBanner,
            {
              backgroundColor: tokens.colors.surfaceAlt,
              borderColor: tokens.colors.border,
            },
          ]}
        >
          <Text variant="caption" color="textMuted">
            {`This list is from ${label}. Finish what you can, or delete it.`}
          </Text>
        </View>
      ) : null}

      <KeyboardAvoidingView
        style={styles.body}
        behavior="padding"
      >
        {status === 'loading' && showSkeleton ? (
          <View style={styles.skeletonWrap}>
            <TodoSkeleton rows={4} />
          </View>
        ) : status === 'error' ? (
          <View style={styles.centerBox}>
            <EmptyState
              title="Could not load to-dos"
              message="Something went wrong loading this day."
              actionLabel="Retry"
              onAction={() => {
                refresh().catch(() => {});
              }}
            />
          </View>
        ) : status === 'ready' && tree.length === 0 ? (
          <View style={styles.centerBox}>
            {past ? (
              <View style={styles.pastEmpty}>
                <EmptyState
                  title="Nothing here"
                  message={`There are no to-dos for ${label}.`}
                />
                <Button
                  title="Back"
                  variant="secondary"
                  onPress={handleGoBack}
                  accessibilityLabel="Go back"
                />
              </View>
            ) : (
              <EmptyState
                title="Plan your day"
                message="Plan your day. Add your first to-do."
              />
            )}
          </View>
        ) : (
          <FlatList
            data={tree}
            renderItem={renderItem}
            keyExtractor={keyExtractor}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          />
        )}

        {!past ? (
          <View style={{ paddingBottom: insets.bottom }}>
            <TodoComposer onAdd={handleAddFromComposer} />
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 56,
    borderBottomWidth: 1,
  },
  headerSideButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  countsLabel: {
    marginTop: spacing.xs,
  },
  progressWrap: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
  },
  pastBanner: {
    marginHorizontal: spacing.md,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: spacing.sm,
    borderWidth: 1,
  },
  body: {
    flex: 1,
  },
  skeletonWrap: {
    padding: spacing.md,
  },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  pastEmpty: {
    alignItems: 'center',
    gap: spacing.md,
  },
  listContent: {
    padding: spacing.md,
    paddingBottom: spacing.xl,
  },
});
