import { useNavigation } from '@react-navigation/native';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing, useTheme } from '@/core/theme';
import { useToday } from '@/core/time';
import { EmptyState, Screen, Text } from '@/core/ui';
import { ChevronIcon } from '@/core/ui/icons';
import { openTodoDay } from '../api/navigation';
import { PastDayCard } from '../components/PastDayCard';
import { TodoSkeleton } from '../components/TodoSkeleton';
import { useHistoryDays } from '../hooks/useTodosHooks';
import type { PastDaySummary } from '../logic/types';
import { confirmAndDeleteDay } from '../services/todoFeedback';

const HISTORY_PAGE_SIZE = 30;

/**
 * Paginated list of all past days that have to-dos, allowing users to open or delete any day.
 */
export function TodoHistoryScreen(): React.JSX.Element {
  const { tokens, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const currentToday = useToday();

  const {
    status,
    showSkeleton,
    days,
    hasMore,
    loadingMore,
    loadMore,
    refresh,
  } = useHistoryDays(HISTORY_PAGE_SIZE);

  const [busyDay, setBusyDay] = useState<string | null>(null);
  const deleteLockRef = useRef(false);

  const handleGoBack = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  const handleOpenDay = useCallback((day: string) => {
    openTodoDay(day);
  }, []);

  const handleDeleteDay = useCallback(
    async (summary: PastDaySummary, label: string) => {
      if (deleteLockRef.current) {
        return;
      }
      deleteLockRef.current = true;
      setBusyDay(summary.day);
      try {
        await confirmAndDeleteDay(summary, label);
      } finally {
        deleteLockRef.current = false;
        setBusyDay(null);
      }
    },
    [],
  );

  const handleEndReached = useCallback(() => {
    if (hasMore && !loadingMore) {
      loadMore().catch(() => {});
    }
  }, [hasMore, loadingMore, loadMore]);

  const renderItem = useCallback(
    ({ item }: { item: PastDaySummary }) => (
      <PastDayCard
        summary={item}
        today={currentToday}
        muteWhenAllDone
        disabled={busyDay === item.day}
        onPress={handleOpenDay}
        onDeleteDay={handleDeleteDay}
      />
    ),
    [busyDay, currentToday, handleDeleteDay, handleOpenDay],
  );

  const keyExtractor = useCallback((item: PastDaySummary) => item.day, []);

  return (
    <Screen accessibilityLabel="Earlier to-dos history screen">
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
            Earlier to-dos
          </Text>
        </View>

        <View style={styles.headerSideButton} />
      </View>

      {status === 'loading' && showSkeleton ? (
        <View style={styles.skeletonWrap}>
          <TodoSkeleton rows={5} />
        </View>
      ) : status === 'error' ? (
        <View style={styles.centerBox}>
          <EmptyState
            title="Could not load history"
            message="Something went wrong reading earlier days."
            actionLabel="Retry"
            onAction={() => {
              refresh().catch(() => {});
            }}
          />
        </View>
      ) : status === 'ready' && days.length === 0 ? (
        <View style={styles.centerBox}>
          <EmptyState
            title="No earlier days yet"
            message="Past days with to-dos will appear here."
          />
        </View>
      ) : (
        <FlatList
          data={days}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.lg },
          ]}
          onEndReached={handleEndReached}
          onEndReachedThreshold={0.4}
          showsVerticalScrollIndicator={false}
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator size="small" color={tokens.colors.primary} />
              </View>
            ) : undefined
          }
        />
      )}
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
  skeletonWrap: {
    padding: spacing.md,
  },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  listContent: {
    padding: spacing.md,
  },
  footerLoader: {
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
});
