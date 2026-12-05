import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Screen } from '@/core/ui';
import { BreakBanner } from '../components/BreakBanner';
import { ReviewSession } from '../components/ReviewSession';
import { BREAK_REVIEW_LIMIT } from '../logic/breakReview';
import { useReviewSessionStore } from '../store/reviewSessionStore';

/**
 * Root-stack screen hosting a quick review of up to 5 cards during Pomodoro breaks.
 * Leaves any already-answered cards saved in SQLite and cleans up session store state on exit.
 */
export function QuickReviewScreen(): React.JSX.Element {
  const navigation = useNavigation();
  const [sessionReady, setSessionReady] = useState(false);
  const isExitingRef = useRef(false);

  useEffect(() => {
    useReviewSessionStore.getState().end();
    setSessionReady(true);
    return () => {
      useReviewSessionStore.getState().end();
    };
  }, []);

  const goBack = useCallback(() => {
    if (isExitingRef.current) {
      return;
    }
    isExitingRef.current = true;
    useReviewSessionStore.getState().end();
    if (navigation.canGoBack()) {
      navigation.goBack();
    }
  }, [navigation]);

  return (
    <Screen style={styles.screen} accessibilityLabel="Quick Review Screen">
      {sessionReady && (
        <ReviewSession
          limit={BREAK_REVIEW_LIMIT}
          onExit={goBack}
          header={<BreakBanner onBack={goBack} />}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
});
