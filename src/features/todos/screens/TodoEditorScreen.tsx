import type { NavigationAction, RouteProp } from '@react-navigation/native';
import { useNavigation, useRoute } from '@react-navigation/native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing, useTheme } from '@/core/theme';
import { today } from '@/core/time';
import {
  BottomSheet,
  Button,
  EmptyState,
  Text,
  TextField,
  type TextFieldRef,
  confirm,
  showToast,
} from '@/core/ui';
import { CloseIcon } from '@/core/ui/icons';
import type { OpenTodoEditorParams } from '../api/navigation';
import {
  addTodo,
  getTodo,
  getTodoNode,
  renameTodo,
} from '../data/todosRepo';
import { TODO_TITLE_MAX_LEN, validateTitle } from '../logic/todoRules';
import type { Todo } from '../logic/types';
import {
  confirmAndDeleteTodo,
  formatTodoRepoError,
} from '../services/todoFeedback';

type TodoEditorParamList = {
  TodoEditor: OpenTodoEditorParams | undefined;
};

/**
 * Transparent modal hosting a BottomSheet for creating or editing a to-do or sub-task.
 */
export function TodoEditorScreen(): React.JSX.Element {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute<RouteProp<TodoEditorParamList, 'TodoEditor'>>();

  const params: OpenTodoEditorParams = route.params ?? {
    mode: 'create',
    day: today(),
  };
  const isEditMode = params.mode === 'edit';
  const editId = params.mode === 'edit' ? params.id : null;
  const createDay = params.mode === 'create' ? params.day : today();
  const createParentId =
    params.mode === 'create' ? params.parentId ?? null : null;
  const initialParentTitle =
    params.mode === 'create' ? params.parentTitle ?? null : null;

  const [title, setTitle] = useState('');
  const [initialTitle, setInitialTitle] = useState('');
  const [parentTitle, setParentTitle] = useState<string | null>(initialParentTitle);
  const [editingTodo, setEditingTodo] = useState<Todo | null>(null);
  const [subTaskCount, setSubTaskCount] = useState(0);
  const [loading, setLoading] = useState(isEditMode);
  const [missing, setMissing] = useState(false);
  const [touched, setTouched] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [snapResetSignal, setSnapResetSignal] = useState(0);

  const inputRef = useRef<TextFieldRef>(null);
  const allowExitRef = useRef(false);
  const confirmOpenRef = useRef(false);
  const submitLockRef = useRef(false);

  // Load parent title in create-subtask mode if not passed via params
  useEffect(() => {
    if (isEditMode || !createParentId || parentTitle) {
      return;
    }
    let cancelled = false;
    getTodo(createParentId)
      .then(row => {
        if (!cancelled && row) {
          setParentTitle(row.title);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [createParentId, isEditMode, parentTitle]);

  // Load existing item & sub-task count in edit mode
  useEffect(() => {
    if (!isEditMode || !editId) {
      return;
    }
    let cancelled = false;
    setLoading(true);
    setMissing(false);

    getTodoNode(editId)
      .then(node => {
        if (cancelled) {
          return;
        }
        if (!node) {
          setMissing(true);
          setLoading(false);
          return;
        }
        const target =
          node.id === editId
            ? node
            : node.children.find(child => child.id === editId) ?? null;
        if (!target) {
          setMissing(true);
          setLoading(false);
          return;
        }
        setEditingTodo(target);
        setSubTaskCount(node.id === editId ? node.children.length : 0);
        setTitle(target.title);
        setInitialTitle(target.title);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setMissing(true);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [editId, isEditMode]);

  const isDirty = isEditMode
    ? !loading && !missing && title.trim() !== initialTitle.trim()
    : title.trim().length > 0;

  const confirmAndLeave = useCallback(
    async (pendingAction?: NavigationAction) => {
      if (confirmOpenRef.current) {
        return;
      }
      confirmOpenRef.current = true;
      Keyboard.dismiss();

      try {
        const shouldDiscard = await confirm({
          title: 'Discard changes?',
          message: 'You have unsaved text. Discard it?',
          confirmLabel: 'Discard',
          cancelLabel: 'Keep editing',
          destructive: true,
        });

        if (shouldDiscard) {
          allowExitRef.current = true;
          if (pendingAction) {
            navigation.dispatch(pendingAction);
          } else {
            navigation.goBack();
          }
        } else {
          setSnapResetSignal(n => n + 1);
        }
      } finally {
        confirmOpenRef.current = false;
      }
    },
    [navigation],
  );

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', event => {
      if (allowExitRef.current || !isDirty) {
        return;
      }
      event.preventDefault();
      confirmAndLeave(event.data.action).catch(() => {});
    });
    return unsubscribe;
  }, [confirmAndLeave, isDirty, navigation]);

  const handleClose = useCallback(() => {
    if (!isDirty) {
      allowExitRef.current = true;
      navigation.goBack();
      return;
    }
    confirmAndLeave().catch(() => {});
  }, [confirmAndLeave, isDirty, navigation]);

  const validation = validateTitle(title);
  const inlineError =
    touched || title.trim().length > TODO_TITLE_MAX_LEN
      ? validation.ok
        ? undefined
        : formatTodoRepoError(validation.error, createParentId !== null)
      : undefined;

  const handleSaveCreate = useCallback(
    async (keepAdding: boolean) => {
      if (submitLockRef.current) {
        return;
      }
      setTouched(true);
      const check = validateTitle(title);
      if (!check.ok) {
        showToast(
          formatTodoRepoError(check.error, createParentId !== null),
          'error',
        );
        return;
      }

      submitLockRef.current = true;
      setIsSubmitting(true);
      try {
        const res = await addTodo({
          day: createDay,
          parentId: createParentId,
          title,
        });
        if (!res.ok) {
          showToast(
            formatTodoRepoError(res.error, createParentId !== null),
            'error',
          );
          return;
        }

        if (keepAdding) {
          setTitle('');
          setTouched(false);
          requestAnimationFrame(() => {
            inputRef.current?.focus();
          });
        } else {
          allowExitRef.current = true;
          navigation.goBack();
        }
      } finally {
        submitLockRef.current = false;
        setIsSubmitting(false);
      }
    },
    [createDay, createParentId, navigation, title],
  );

  const handleSaveEdit = useCallback(async () => {
    if (submitLockRef.current || !editingTodo) {
      return;
    }
    setTouched(true);
    const check = validateTitle(title);
    if (!check.ok) {
      showToast(
        formatTodoRepoError(check.error, editingTodo.parentId !== null),
        'error',
      );
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      const res = await renameTodo(editingTodo.id, title);
      if (!res.ok) {
        showToast(
          formatTodoRepoError(res.error, editingTodo.parentId !== null),
          'error',
        );
        return;
      }
      allowExitRef.current = true;
      navigation.goBack();
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  }, [editingTodo, navigation, title]);

  const handleDeleteEdit = useCallback(async () => {
    if (submitLockRef.current || !editingTodo) {
      return;
    }
    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      const deleted = await confirmAndDeleteTodo(editingTodo, subTaskCount);
      if (deleted) {
        allowExitRef.current = true;
        navigation.goBack();
      }
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  }, [editingTodo, navigation, subTaskCount]);

  const headerTitle = isEditMode
    ? editingTodo?.parentId
      ? 'Edit sub-task'
      : 'Edit to-do'
    : createParentId
      ? parentTitle
        ? `New sub-task of ${parentTitle}`
        : 'New sub-task'
      : 'New to-do';

  const placeholder = createParentId || editingTodo?.parentId
    ? 'Sub-task title'
    : 'What needs doing?';

  return (
    <View style={styles.root}>
      <BottomSheet
        inline
        visible
        onClose={handleClose}
        snapResetSignal={snapResetSignal}
        accessibilityLabel="To-do editor"
        style={[
          styles.sheet,
          { paddingBottom: Math.max(insets.bottom, spacing.lg) },
        ]}
      >
        <View style={styles.header}>
          <Text
            variant="heading"
            color="text"
            accessibilityRole="header"
            numberOfLines={1}
            style={styles.headerTitle}
          >
            {headerTitle}
          </Text>
          <Pressable
            onPress={handleClose}
            accessibilityRole="button"
            accessibilityLabel="Close editor"
            hitSlop={spacing.xs}
            style={styles.closeButton}
          >
            <CloseIcon size={20} color={tokens.colors.textMuted} />
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.stateBox}>
            <ActivityIndicator size="small" color={tokens.colors.primary} />
          </View>
        ) : missing ? (
          <View style={styles.stateBox}>
            <EmptyState
              title="Item not found"
              message="This to-do may have been deleted."
              actionLabel="Close"
              onAction={handleClose}
            />
          </View>
        ) : (
          <View>
            <TextField
              inputRef={inputRef}
              label="TITLE"
              placeholder={placeholder}
              value={title}
              onChangeText={text => {
                setTouched(true);
                setTitle(text);
              }}
              maxLength={TODO_TITLE_MAX_LEN}
              enforceMaxLength={false}
              autoFocus={!isEditMode}
              returnKeyType="done"
              onSubmitEditing={() => {
                if (isEditMode) {
                  handleSaveEdit().catch(() => {});
                } else {
                  handleSaveCreate(true).catch(() => {});
                }
              }}
              error={inlineError}
              accessibilityLabel="To-do title input"
            />

            <View
              style={[
                styles.actionsFooter,
                { borderTopColor: tokens.colors.border },
              ]}
            >
              {isEditMode ? (
                <>
                  <Button
                    title="Save"
                    onPress={() => {
                      handleSaveEdit().catch(() => {});
                    }}
                    disabled={!validation.ok || isSubmitting}
                    loading={isSubmitting}
                    accessibilityLabel="Save to-do"
                    style={styles.primaryAction}
                  />
                  <Button
                    title="Delete"
                    variant="ghost"
                    onPress={() => {
                      handleDeleteEdit().catch(() => {});
                    }}
                    disabled={isSubmitting}
                    accessibilityLabel="Delete to-do"
                    textStyle={{ color: tokens.colors.danger }}
                    style={styles.secondaryAction}
                  />
                </>
              ) : (
                <>
                  <Button
                    title="Save & next"
                    onPress={() => {
                      handleSaveCreate(true).catch(() => {});
                    }}
                    disabled={isSubmitting}
                    loading={isSubmitting}
                    accessibilityLabel="Save and add next"
                    style={styles.primaryAction}
                  />
                  <Button
                    title="Save & close"
                    variant="ghost"
                    onPress={() => {
                      handleSaveCreate(false).catch(() => {});
                    }}
                    disabled={isSubmitting}
                    accessibilityLabel="Save and close"
                    style={styles.secondaryAction}
                  />
                </>
              )}
            </View>
          </View>
        )}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  sheet: {
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  headerTitle: {
    flex: 1,
    marginRight: spacing.sm,
  },
  closeButton: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  stateBox: {
    paddingVertical: spacing.xl,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionsFooter: {
    marginTop: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
  },
  primaryAction: {
    width: '100%',
  },
  secondaryAction: {
    marginTop: spacing.xs,
    width: '100%',
  },
});
