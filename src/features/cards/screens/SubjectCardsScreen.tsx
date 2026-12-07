import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  FlatList,
  type ListRenderItemInfo,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  type RouteProp,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import { eventBus } from '@/core/events';
import { spacing, useTheme } from '@/core/theme';
import { endOfDay } from '@/core/time';
import { EmptyState, Screen, Text } from '@/core/ui';
import { ChevronIcon, PlusIcon } from '@/core/ui/icons';
import { useSubject } from '@/features/subjects';
import { openCardEditor } from '../api/openCardEditor';
import {
  CARD_ROW_BASE_HEIGHT,
  CARD_ROW_GAP,
  SubjectCardRow,
} from '../components/SubjectCardRow';
import { listBySubject } from '../data/cardsRepo';
import {
  appendCardPage,
  cardStatusKind,
  cardStatusLabel,
  hasMoreCards,
  SUBJECT_CARDS_PAGE_SIZE,
} from '../logic/cardStatus';
import type { Card } from '../logic/types';

export interface SubjectCardsRouteParams {
  subjectId?: string;
}

type SubjectCardsParamList = {
  SubjectCards: SubjectCardsRouteParams;
};

const ITEM_KEY_EXTRACTOR = (item: Card): string => item.id;

function CardSeparator(): React.JSX.Element {
  return <View style={styles.separator} />;
}

/**
 * Root-stack screen displaying paginated flashcards for a selected subject.
 */
export function SubjectCardsScreen(): React.JSX.Element {
  const { tokens, isDark } = useTheme();
  const headerIconColor = isDark ? tokens.colors.primary : tokens.colors.text;
  const { fontScale } = useWindowDimensions();
  const navigation = useNavigation();
  const route =
    useRoute<RouteProp<SubjectCardsParamList, 'SubjectCards'>>();

  const subjectId = route.params?.subjectId ?? '';
  const subject = useSubject(subjectId);

  const [cards, setCards] = useState<Card[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [timeAnchor, setTimeAnchor] = useState(() => Date.now());

  const cardsCountRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const requestIdRef = useRef(0);

  cardsCountRef.current = cards.length;

  const rowHeight = Math.max(
    CARD_ROW_BASE_HEIGHT,
    Math.ceil(CARD_ROW_BASE_HEIGHT * fontScale),
  );

  const loadInitial = useCallback(
    async (keepLoadedCount = false) => {
      if (!subjectId) {
        setCards([]);
        setHasMore(false);
        setLoading(false);
        return;
      }

      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;
      const limit = keepLoadedCount
        ? Math.max(SUBJECT_CARDS_PAGE_SIZE, cardsCountRef.current)
        : SUBJECT_CARDS_PAGE_SIZE;

      try {
        setError(null);
        const rows = await listBySubject(subjectId, { limit, offset: 0 });
        if (requestIdRef.current !== requestId) {
          return;
        }
        setCards(rows);
        setHasMore(hasMoreCards(rows.length, limit));
        setTimeAnchor(Date.now());
      } catch {
        if (requestIdRef.current === requestId) {
          setError('Could not load flashcards.');
        }
      } finally {
        if (requestIdRef.current === requestId) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [subjectId],
  );

  useEffect(() => {
    setLoading(true);
    setCards([]);
    setHasMore(false);
    loadingMoreRef.current = false;
    loadInitial(false).catch(() => {});
  }, [loadInitial]);

  useEffect(() => {
    const unsubChanged = eventBus.on('cards/changed', payload => {
      if (payload.subjectId === null || payload.subjectId === subjectId) {
        loadInitial(true).catch(() => {});
      }
    });
    const unsubReviewed = eventBus.on('cards/reviewed', () => {
      loadInitial(true).catch(() => {});
    });
    return () => {
      unsubChanged();
      unsubReviewed();
    };
  }, [loadInitial, subjectId]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    loadingMoreRef.current = false;
    loadInitial(false).catch(() => {});
  }, [loadInitial]);

  const handleEndReached = useCallback(() => {
    if (
      loading ||
      refreshing ||
      !hasMore ||
      loadingMoreRef.current ||
      !subjectId
    ) {
      return;
    }

    loadingMoreRef.current = true;
    setLoadingMore(true);
    const offset = cardsCountRef.current;
    const activeRequestId = requestIdRef.current;

    listBySubject(subjectId, {
      limit: SUBJECT_CARDS_PAGE_SIZE,
      offset,
    })
      .then(nextRows => {
        if (requestIdRef.current !== activeRequestId) {
          return;
        }
        setCards(prev => appendCardPage(prev, nextRows));
        setHasMore(hasMoreCards(nextRows.length, SUBJECT_CARDS_PAGE_SIZE));
      })
      .catch(() => {})
      .finally(() => {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      });
  }, [hasMore, loading, refreshing, subjectId]);

  const handleGoBack = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  const handlePressCard = useCallback((cardId: string) => {
    openCardEditor({ mode: 'edit', cardId });
  }, []);

  const handleAddCard = useCallback(() => {
    openCardEditor({ mode: 'create', subjectId });
  }, [subjectId]);

  const handleRetry = useCallback(() => {
    setLoading(true);
    loadInitial(false).catch(() => {});
  }, [loadInitial]);

  const getItemLayout = useCallback(
    (_data: ArrayLike<Card> | null | undefined, index: number) => ({
      length: rowHeight,
      offset: (rowHeight + CARD_ROW_GAP) * index,
      index,
    }),
    [rowHeight],
  );

  const endOfToday = endOfDay(timeAnchor);

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<Card>) => (
      <SubjectCardRow
        card={item}
        statusLabel={cardStatusLabel(item, timeAnchor, endOfToday)}
        statusKind={cardStatusKind(item, timeAnchor, endOfToday)}
        rowHeight={rowHeight}
        onPress={handlePressCard}
      />
    ),
    [endOfToday, handlePressCard, rowHeight, timeAnchor],
  );

  const listFooter = loadingMore ? (
    <View style={styles.footerLoader}>
      <ActivityIndicator size="small" color={tokens.colors.primary} />
    </View>
  ) : undefined;

  const headerTitle = subject?.name ?? 'Subject';

  return (
    <Screen style={styles.screen} accessibilityLabel="Subject cards screen">
      <View
        style={[
          styles.header,
          { borderBottomColor: tokens.colors.border },
        ]}
      >
        <Pressable
          onPress={handleGoBack}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={styles.backButton}
        >
          <ChevronIcon
            direction="left"
            size={24}
            color={headerIconColor}
          />
        </Pressable>

        <View style={styles.headerTitleGroup}>
          {Boolean(subject) && (
            <View
              style={[
                styles.headerDot,
                { backgroundColor: subject?.color ?? tokens.colors.primary },
              ]}
            />
          )}
          <Text
            variant="title"
            color="text"
            accessibilityRole="header"
            numberOfLines={1}
            ellipsizeMode="tail"
            style={styles.headerTitle}
          >
            {headerTitle}
          </Text>
        </View>

        {Boolean(subject) && (
          <Pressable
            onPress={handleAddCard}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Add card"
            style={styles.addButton}
          >
            <PlusIcon size={24} color={headerIconColor} />
          </Pressable>
        )}
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={tokens.colors.primary} />
        </View>
      ) : error ? (
        <View style={styles.centered}>
          <EmptyState
            title="Could not load flashcards"
            message={error}
            actionLabel="Retry"
            onAction={handleRetry}
          />
        </View>
      ) : !subject ? (
        <View style={styles.centered}>
          <EmptyState
            title="Subject not found"
            message="This subject may have been deleted."
            actionLabel="Go back"
            onAction={handleGoBack}
          />
        </View>
      ) : cards.length === 0 ? (
        <View style={styles.centered}>
          <EmptyState
            title="No flashcards yet"
            message={`Add your first card to ${subject.name}.`}
            actionLabel="Add card"
            onAction={handleAddCard}
          />
        </View>
      ) : (
        <FlatList
          data={cards}
          keyExtractor={ITEM_KEY_EXTRACTOR}
          renderItem={renderItem}
          getItemLayout={getItemLayout}
          ItemSeparatorComponent={CardSeparator}
          ListFooterComponent={listFooter}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          onEndReached={handleEndReached}
          onEndReachedThreshold={0.4}
          initialNumToRender={15}
          maxToRenderPerBatch={15}
          windowSize={5}
          removeClippedSubviews
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  backButton: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  addButton: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  headerTitleGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: spacing.sm,
  },
  headerTitle: {
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  listContent: {
    padding: spacing.lg,
  },
  separator: {
    height: CARD_ROW_GAP,
  },
  footerLoader: {
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
});
