import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  type NavigationAction,
  type RouteProp,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import { eventBus } from '@/core/events';
import { navigateToScreen } from '@/core/navigation';
import { spacing, useTheme } from '@/core/theme';
import {
  BottomSheet,
  Button,
  confirm,
  EmptyState,
  showToast,
  Text,
  TextField,
  type TextFieldRef,
} from '@/core/ui';
import { CloseIcon } from '@/core/ui/icons';
import { SubjectPicker, useSubjects } from '@/features/subjects';
import type { OpenCardEditorParams } from '../api/openCardEditor';
import { lastSubjectIdSetting } from '../data/cardPrefs';
import {
  createCard,
  deleteCard,
  getCard,
  listBySubject,
  updateCard,
} from '../data/cardsRepo';
import {
  type CardEditorFormState,
  createInitialFormState,
  hasDuplicateFront,
  isCardEditorDirty,
  resetAfterSaveAndNext,
  resolveDefaultSubjectId,
  validateCardEditorForm,
} from '../logic/cardEditorForm';
import type { Card } from '../logic/types';
import { CARD_TEXT_MAX_LEN } from '../logic/validateCard';

type CardEditorParamList = {
  CardEditor: OpenCardEditorParams | undefined;
};

/**
 * Root-stack transparent modal hosting a BottomSheet for creating or editing a flashcard.
 */
export function CardEditorScreen(): React.JSX.Element {
  const { tokens, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute<RouteProp<CardEditorParamList, 'CardEditor'>>();
  const subjects = useSubjects();

  const params: OpenCardEditorParams = route.params ?? { mode: 'create' };
  const isEditMode = params.mode === 'edit';
  const editCardId = params.mode === 'edit' ? params.cardId : null;
  const paramSubjectId =
    params.mode === 'create' ? params.subjectId : undefined;

  const subjectIds = useMemo(() => subjects.map(s => s.id), [subjects]);

  const [form, setForm] = useState<CardEditorFormState>(() =>
    createInitialFormState({
      mode: 'create',
      paramSubjectId,
      lastSubjectId: lastSubjectIdSetting.get(),
      availableSubjectIds: subjectIds,
    }),
  );
  const [loadingCard, setLoadingCard] = useState(isEditMode);
  const [missingCard, setMissingCard] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [touched, setTouched] = useState({ front: false, back: false });
  const [existingSubjectCards, setExistingSubjectCards] = useState<Card[]>([]);
  const [snapResetSignal, setSnapResetSignal] = useState(0);
  const [keyboardVisible, setKeyboardVisible] = useState(!isEditMode);

  const frontInputRef = useRef<TextFieldRef>(null);
  const backInputRef = useRef<TextFieldRef>(null);
  const allowExitRef = useRef(false);
  const isConfirmingRef = useRef(false);
  const suppressBlurRef = useRef(false);
  const suppressBlurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', () => {
      setKeyboardVisible(true);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardVisible(false);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
      if (suppressBlurTimerRef.current) {
        clearTimeout(suppressBlurTimerRef.current);
      }
    };
  }, []);

  // Load card data in edit mode
  useEffect(() => {
    if (!isEditMode || !editCardId) {
      return;
    }

    let cancelled = false;
    setLoadingCard(true);
    setMissingCard(false);

    getCard(editCardId)
      .then(card => {
        if (cancelled) {
          return;
        }
        if (!card) {
          setMissingCard(true);
          setLoadingCard(false);
          return;
        }
        setForm(
          createInitialFormState({
            mode: 'edit',
            card,
          }),
        );
        setLoadingCard(false);
      })
      .catch(() => {
        if (!cancelled) {
          setMissingCard(true);
          setLoadingCard(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isEditMode, editCardId]);

  // Ensure create mode selects a newly created subject when returning from ManageSubjects
  useEffect(() => {
    if (isEditMode) {
      return;
    }
    if (subjects.length === 0) {
      if (form.subjectId !== null) {
        setForm(prev => ({
          ...prev,
          subjectId: null,
          initialSubjectId: null,
        }));
      }
      return;
    }

    if (!form.subjectId || !subjectIds.includes(form.subjectId)) {
      const resolved = resolveDefaultSubjectId({
        paramSubjectId,
        lastSubjectId: lastSubjectIdSetting.get(),
        availableSubjectIds: subjectIds,
      });
      setForm(prev => ({
        ...prev,
        subjectId: resolved,
        initialSubjectId: resolved,
      }));
    }
  }, [isEditMode, subjects.length, subjectIds, form.subjectId, paramSubjectId]);

  // Load existing cards in selected subject for soft duplicate detection
  const refreshSubjectCards = useCallback((targetSubjectId: string | null) => {
    if (!targetSubjectId) {
      setExistingSubjectCards([]);
      return;
    }
    listBySubject(targetSubjectId, { limit: 2000, offset: 0 })
      .then(rows => {
        setExistingSubjectCards(rows);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshSubjectCards(form.subjectId);
    const unsubChanged = eventBus.on('cards/changed', payload => {
      if (payload.subjectId === null || payload.subjectId === form.subjectId) {
        refreshSubjectCards(form.subjectId);
      }
    });
    return unsubChanged;
  }, [form.subjectId, refreshSubjectCards]);

  const isDirty = useMemo(
    () => !loadingCard && !missingCard && isCardEditorDirty(form),
    [loadingCard, missingCard, form],
  );

  const confirmAndLeave = useCallback(
    async (pendingAction?: NavigationAction) => {
      if (isConfirmingRef.current) {
        return;
      }
      isConfirmingRef.current = true;
      try {
        const shouldDiscard = await confirm({
          title: 'Discard this card?',
          message: 'Your unsaved changes will be lost.',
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
        isConfirmingRef.current = false;
      }
    },
    [navigation],
  );

  // Intercept Android hardware back / programmatic back when unsaved edits exist
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', event => {
      if (allowExitRef.current || !isDirty) {
        return;
      }
      event.preventDefault();
      confirmAndLeave(event.data.action).catch(() => {});
    });
    return unsubscribe;
  }, [navigation, isDirty, confirmAndLeave]);

  const handleAttemptClose = useCallback(() => {
    if (!isDirty) {
      allowExitRef.current = true;
      navigation.goBack();
      return;
    }
    confirmAndLeave().catch(() => {});
  }, [isDirty, navigation, confirmAndLeave]);

  const validation = useMemo(() => validateCardEditorForm(form), [form]);

  const duplicateFront = useMemo(
    () =>
      hasDuplicateFront({
        front: form.front,
        existingCards: existingSubjectCards,
        excludeCardId: form.cardId,
      }),
    [form.front, existingSubjectCards, form.cardId],
  );

  const frontError =
    touched.front || form.front.length > CARD_TEXT_MAX_LEN
      ? validation.errors.front
      : undefined;
  const backError =
    touched.back || form.back.length > CARD_TEXT_MAX_LEN
      ? validation.errors.back
      : undefined;

  const handleFrontChange = useCallback((text: string) => {
    suppressBlurRef.current = false;
    setTouched(prev => (prev.front ? prev : { ...prev, front: true }));
    setForm(prev => ({ ...prev, front: text }));
  }, []);

  const handleBackChange = useCallback((text: string) => {
    suppressBlurRef.current = false;
    setTouched(prev => (prev.back ? prev : { ...prev, back: true }));
    setForm(prev => ({ ...prev, back: text }));
  }, []);

  const handleFrontBlur = useCallback(() => {
    if (suppressBlurRef.current) {
      return;
    }
    setTouched(prev => (prev.front ? prev : { ...prev, front: true }));
  }, []);

  const handleBackBlur = useCallback(() => {
    if (suppressBlurRef.current) {
      return;
    }
    setTouched(prev => (prev.back ? prev : { ...prev, back: true }));
  }, []);

  const handleFrontSubmit = useCallback(() => {
    backInputRef.current?.focus();
  }, []);

  const handleSubjectChange = useCallback((nextId: string | null) => {
    if (!nextId) {
      return;
    }
    setForm(prev => ({ ...prev, subjectId: nextId }));
  }, []);

  const handleGoToManageSubjects = useCallback(() => {
    navigateToScreen('ManageSubjects');
  }, []);

  const handleSaveCreate = useCallback(
    async (keepAdding: boolean) => {
      setTouched({ front: true, back: true });
      if (!validation.valid || !form.subjectId || isSubmitting) {
        return;
      }

      setIsSubmitting(true);
      try {
        const result = await createCard({
          subjectId: form.subjectId,
          front: validation.trimmedFront,
          back: validation.trimmedBack,
        });
        if (!result.ok) {
          showToast('Could not save card', 'error');
          return;
        }

        lastSubjectIdSetting.set(form.subjectId);
        showToast('Saved', 'success');

        if (keepAdding) {
          suppressBlurRef.current = true;
          if (suppressBlurTimerRef.current) {
            clearTimeout(suppressBlurTimerRef.current);
          }
          setForm(prev => resetAfterSaveAndNext(prev));
          setTouched({ front: false, back: false });
          requestAnimationFrame(() => {
            frontInputRef.current?.focus();
            suppressBlurTimerRef.current = setTimeout(() => {
              suppressBlurRef.current = false;
              suppressBlurTimerRef.current = null;
            }, 150);
          });
        } else {
          allowExitRef.current = true;
          navigation.goBack();
        }
      } catch {
        showToast('Could not save card', 'error');
      } finally {
        setIsSubmitting(false);
      }
    },
    [validation, form.subjectId, isSubmitting, navigation],
  );

  const handleSaveEdit = useCallback(async () => {
    setTouched({ front: true, back: true });
    if (!form.cardId || !validation.valid || !form.subjectId || isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await updateCard(form.cardId, {
        subjectId: form.subjectId,
        front: validation.trimmedFront,
        back: validation.trimmedBack,
      });
      if (!result.ok) {
        showToast('Could not save card', 'error');
        return;
      }

      lastSubjectIdSetting.set(form.subjectId);
      showToast('Saved', 'success');
      allowExitRef.current = true;
      navigation.goBack();
    } catch {
      showToast('Could not save card', 'error');
    } finally {
      setIsSubmitting(false);
    }
  }, [form.cardId, form.subjectId, validation, isSubmitting, navigation]);

  const handleDeleteCard = useCallback(async () => {
    if (!form.cardId || isSubmitting) {
      return;
    }
    const confirmed = await confirm({
      title: 'Delete card?',
      message: 'This flashcard and its review history will be deleted.',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      destructive: true,
    });
    if (!confirmed) {
      return;
    }

    setIsSubmitting(true);
    try {
      await deleteCard(form.cardId);
      showToast('Card deleted', 'info');
      allowExitRef.current = true;
      navigation.goBack();
    } catch {
      showToast('Could not delete card', 'error');
    } finally {
      setIsSubmitting(false);
    }
  }, [form.cardId, isSubmitting, navigation]);

  const title = isEditMode ? 'Edit card' : 'New card';

  return (
    <View
      style={styles.root}
      pointerEvents="box-none"
      accessibilityLabel="Card editor modal"
    >
      <BottomSheet
        inline
        visible
        snapResetSignal={snapResetSignal}
        onClose={handleAttemptClose}
        accessibilityLabel={isEditMode ? 'Edit card sheet' : 'New card sheet'}
        style={[
          styles.sheet,
          { paddingBottom: keyboardVisible ? spacing.sm : spacing.sm + insets.bottom },
        ]}
      >
        <View style={styles.header}>
          <Text variant="title" color="text" accessibilityRole="header">
            {title}
          </Text>
          <Pressable
            onPress={handleAttemptClose}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Close editor"
            style={styles.closeButton}
          >
            <CloseIcon size={22} color={tokens.colors.textMuted} />
          </Pressable>
        </View>

        {loadingCard ? (
          <View style={styles.stateBox}>
            <ActivityIndicator size="large" color={tokens.colors.primary} />
          </View>
        ) : missingCard ? (
          <View style={styles.stateBox}>
            <EmptyState
              title="Card not found"
              message="This flashcard may have been deleted."
              actionLabel="Close"
              onAction={handleAttemptClose}
            />
          </View>
        ) : subjects.length === 0 ? (
          <View style={styles.stateBox}>
            <EmptyState
              title="No subjects yet"
              message="Create a subject before adding flashcards."
              actionLabel="Create a subject"
              onAction={handleGoToManageSubjects}
            />
          </View>
        ) : (
          <View style={styles.formWrapper}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              bounces={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollContent}
            >
              <TextField
                inputRef={frontInputRef}
                label="FRONT"
                placeholder="Question or prompt"
                value={form.front}
                onChangeText={handleFrontChange}
                onBlur={handleFrontBlur}
                multiline
                numberOfLines={3}
                maxLength={CARD_TEXT_MAX_LEN}
                enforceMaxLength={false}
                autoFocus={!isEditMode}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={handleFrontSubmit}
                error={frontError}
                accessibilityLabel="Card front input"
                inputContainerStyle={styles.multilineContainer}
                inputStyle={styles.multilineInput}
              />

              {duplicateFront && (
                <Text
                  variant="caption"
                  color={isDark ? 'primary' : 'danger'}
                  style={styles.duplicateWarning}
                >
                  A card with this question already exists
                </Text>
              )}

              <TextField
                inputRef={backInputRef}
                label="BACK"
                placeholder="Answer or explanation"
                value={form.back}
                onChangeText={handleBackChange}
                onBlur={handleBackBlur}
                multiline
                numberOfLines={2}
                maxLength={CARD_TEXT_MAX_LEN}
                enforceMaxLength={false}
                error={backError}
                accessibilityLabel="Card back input"
                inputContainerStyle={styles.multilineContainer}
                inputStyle={styles.multilineInput}
              />

              <View style={styles.subjectSection}>
                <Text
                  variant="caption"
                  color="textMuted"
                  style={styles.subjectLabel}
                >
                  SUBJECT
                </Text>
                <SubjectPicker
                  value={form.subjectId}
                  onChange={handleSubjectChange}
                  allowNone={false}
                  accessibilityLabel="Card subject picker"
                />
              </View>
            </ScrollView>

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
                    onPress={handleSaveEdit}
                    disabled={!validation.valid || isSubmitting}
                    loading={isSubmitting}
                    accessibilityLabel="Save card"
                    style={styles.primaryAction}
                  />
                  <Button
                    title="Delete card"
                    variant="ghost"
                    onPress={handleDeleteCard}
                    disabled={isSubmitting}
                    accessibilityLabel="Delete card"
                    textStyle={{ color: tokens.colors.danger }}
                    style={styles.secondaryAction}
                  />
                </>
              ) : (
                <>
                  <Button
                    title="Save & next"
                    onPress={() => handleSaveCreate(true)}
                    disabled={!validation.valid || isSubmitting}
                    loading={isSubmitting}
                    accessibilityLabel="Save and add next card"
                    style={styles.primaryAction}
                  />
                  <Button
                    title="Save & close"
                    variant="ghost"
                    onPress={() => handleSaveCreate(false)}
                    disabled={!validation.valid || isSubmitting}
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
    maxHeight: '95%',
    paddingBottom: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  closeButton: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  stateBox: {
    paddingVertical: spacing.xxl,
    justifyContent: 'center',
    alignItems: 'center',
  },
  formWrapper: {
    flexShrink: 1,
  },
  scrollContent: {
    paddingBottom: spacing.xs,
  },
  multilineContainer: {
    minHeight: 56,
  },
  multilineInput: {
    minHeight: 48,
    paddingVertical: spacing.xs,
  },
  duplicateWarning: {
    marginBottom: spacing.sm,
  },
  subjectSection: {
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
    alignItems: 'flex-start',
  },
  subjectLabel: {
    marginBottom: spacing.xs,
    fontWeight: '600',
  },
  actionsFooter: {
    paddingTop: spacing.sm,
    borderTopWidth: 1,
  },
  primaryAction: {
    width: '100%',
  },
  secondaryAction: {
    marginTop: spacing.xs,
    minHeight: 44,
  },
});
