import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  type ListRenderItemInfo,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { navigateToScreen } from '@/core/navigation';
import { spacing, useTheme } from '@/core/theme';
import { EmptyState, Screen, Text } from '@/core/ui';
import { CardsIcon, PlusIcon } from '@/core/ui/icons';
import {
  type Subject,
  useSubjects,
  useSubjectsStore,
} from '@/features/subjects';
import { openCardEditor } from '../api/openCardEditor';
import {
  LIBRARY_ROW_BASE_HEIGHT,
  LIBRARY_ROW_GAP,
  LibrarySubjectRow,
} from '../components/LibrarySubjectRow';
import { useCardCounts } from '../data/hooks';
import { useCardsStore } from '../store/cardsStore';

interface SubjectLibraryEntry {
  subject: Subject;
  totalCount: number;
  dueCount: number;
}

const ITEM_KEY_EXTRACTOR = (item: SubjectLibraryEntry): string => item.subject.id;

function RowSeparator(): React.JSX.Element {
  return <View style={styles.separator} />;
}

/**
 * Library sub-tab displaying all subjects with card totals and due counts.
 */
export function LibraryScreen(): React.JSX.Element {
  const { tokens } = useTheme();
  const { fontScale } = useWindowDimensions();

  const subjects = useSubjects();
  const subjectsStatus = useSubjectsStore(state => state.status);
  const cardsStatus = useCardsStore(state => state.status);
  const cardCounts = useCardCounts();

  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (subjectsStatus === 'idle') {
      useSubjectsStore
        .getState()
        .load()
        .catch(() => {});
    }
  }, [subjectsStatus]);

  const countsMap = useMemo(() => {
    const map = new Map<string, { total: number; due: number }>();
    for (const c of cardCounts) {
      map.set(c.subjectId, { total: c.total, due: c.due });
    }
    return map;
  }, [cardCounts]);

  const entries = useMemo<SubjectLibraryEntry[]>(() => {
    return subjects.map(subject => {
      const counts = countsMap.get(subject.id);
      return {
        subject,
        totalCount: counts?.total ?? 0,
        dueCount: counts?.due ?? 0,
      };
    });
  }, [subjects, countsMap]);

  const totalCards = useMemo(
    () => entries.reduce((sum, entry) => sum + entry.totalCount, 0),
    [entries],
  );

  const rowHeight = Math.max(
    LIBRARY_ROW_BASE_HEIGHT,
    Math.ceil(LIBRARY_ROW_BASE_HEIGHT * fontScale),
  );

  const getItemLayout = useCallback(
    (_data: ArrayLike<SubjectLibraryEntry> | null | undefined, index: number) => ({
      length: rowHeight,
      offset: (rowHeight + LIBRARY_ROW_GAP) * index,
      index,
    }),
    [rowHeight],
  );

  const handleOpenSubject = useCallback((subjectId: string) => {
    navigateToScreen('SubjectCards', { subjectId });
  }, []);

  const handleOpenCreate = useCallback(() => {
    openCardEditor({ mode: 'create' });
  }, []);

  const handleOpenManageSubjects = useCallback(() => {
    navigateToScreen('ManageSubjects');
  }, []);

  const handleRetry = useCallback(() => {
    useSubjectsStore
      .getState()
      .load()
      .catch(() => {});
    useCardsStore
      .getState()
      .refresh()
      .catch(() => {});
  }, []);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    Promise.all([
      useSubjectsStore.getState().load(),
      useCardsStore.getState().refresh(),
    ])
      .catch(() => {})
      .finally(() => {
        setRefreshing(false);
      });
  }, []);

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<SubjectLibraryEntry>) => (
      <LibrarySubjectRow
        subject={item.subject}
        totalCount={item.totalCount}
        dueCount={item.dueCount}
        rowHeight={rowHeight}
        onPress={handleOpenSubject}
      />
    ),
    [handleOpenSubject, rowHeight],
  );

  const isLoadingInitial =
    (subjectsStatus === 'idle' ||
      subjectsStatus === 'loading' ||
      cardsStatus === 'idle') &&
    subjects.length === 0;

  if (subjectsStatus === 'error' && subjects.length === 0) {
    return (
      <Screen style={styles.screen} accessibilityLabel="Card Library Screen">
        <View style={styles.header}>
          <Text variant="title" color="text" accessibilityRole="header">
            My subjects
          </Text>
        </View>
        <View style={styles.centered}>
          <EmptyState
            title="Could not load library"
            message="Please try again."
            actionLabel="Retry"
            onAction={handleRetry}
          />
        </View>
      </Screen>
    );
  }

  if (isLoadingInitial) {
    return (
      <Screen style={styles.screen} accessibilityLabel="Card Library Screen">
        <View style={styles.header}>
          <Text variant="title" color="text" accessibilityRole="header">
            My subjects
          </Text>
        </View>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={tokens.colors.primary} />
        </View>
      </Screen>
    );
  }

  const listFooter =
    entries.length > 0 && totalCards === 0 ? (
      <EmptyState
        title="Add your first flashcard"
        message="Create flashcards to start spaced-repetition reviews."
        actionLabel="Add flashcard"
        onAction={handleOpenCreate}
        style={styles.zeroCardsFooter}
      />
    ) : undefined;

  return (
    <Screen style={styles.screen} accessibilityLabel="Card Library Screen">
      <View style={styles.header}>
        <Text variant="title" color="text" accessibilityRole="header">
          My subjects
        </Text>
      </View>

      {entries.length === 0 ? (
        <View style={styles.centered}>
          <EmptyState
            title="Add a subject first"
            message="Organize your flashcards by creating your first subject."
            icon={<CardsIcon size={40} color={tokens.colors.textMuted} />}
            actionLabel="Manage subjects"
            onAction={handleOpenManageSubjects}
          />
        </View>
      ) : (
        <FlatList
          data={entries}
          keyExtractor={ITEM_KEY_EXTRACTOR}
          renderItem={renderItem}
          getItemLayout={getItemLayout}
          ItemSeparatorComponent={RowSeparator}
          ListFooterComponent={listFooter}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={5}
        />
      )}

      <Pressable
        onPress={handleOpenCreate}
        accessibilityRole="button"
        accessibilityLabel="Add flashcard"
        style={({ pressed }) => [
          styles.fab,
          {
            backgroundColor: tokens.colors.primary,
            borderRadius: tokens.radii.pill,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <PlusIcon size={24} color={tokens.colors.onPrimary} />
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 96,
  },
  separator: {
    height: LIBRARY_ROW_GAP,
  },
  zeroCardsFooter: {
    marginTop: spacing.lg,
  },
  fab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.lg,
    width: 56,
    height: 56,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
  },
});
