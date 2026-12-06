import React, { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  interpolate,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { radii, spacing, useTheme } from '@/core/theme';
import { Text } from '@/core/ui';
import { SubjectChip } from '@/features/subjects';
import type { Card } from '../logic/types';

export type ReviewFlipCardProps = {
  card: Card;
  subjectName: string;
  subjectColor: string;
  flipped: boolean;
  onFlip: () => void;
};

const FLIP_DURATION_MS = 300;
const REDUCED_FLIP_DURATION_MS = 150;

/**
 * Animated two-sided flashcard with 300ms 3D rotateY flip (150ms crossfade when reduced motion is enabled).
 */
export function ReviewFlipCard({
  card,
  subjectName,
  subjectColor,
  flipped,
  onFlip,
}: ReviewFlipCardProps): React.JSX.Element {
  const { tokens, isDark } = useTheme();
  const reanimatedReduced = useReducedMotion();
  const [osReducedMotion, setOsReducedMotion] = useState<boolean>(
    reanimatedReduced,
  );
  const flipProgress = useSharedValue(flipped ? 1 : 0);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (mounted) {
          setOsReducedMotion(enabled);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const reducedMotion = reanimatedReduced || osReducedMotion;

  useEffect(() => {
    flipProgress.value = withTiming(flipped ? 1 : 0, {
      duration: reducedMotion ? REDUCED_FLIP_DURATION_MS : FLIP_DURATION_MS,
      reduceMotion: ReduceMotion.System,
    });
  }, [flipped, reducedMotion, flipProgress]);

  const frontAnimatedStyle = useAnimatedStyle(() => {
    'worklet';
    const p = flipProgress.value;
    if (reducedMotion) {
      return {
        opacity: 1 - p,
        transform: [],
      };
    }
    const rotateDeg = interpolate(p, [0, 1], [0, 180]);
    return {
      opacity: p < 0.5 ? 1 : 0,
      transform: [{ perspective: 1000 }, { rotateY: `${rotateDeg}deg` }],
    };
  });

  const backAnimatedStyle = useAnimatedStyle(() => {
    'worklet';
    const p = flipProgress.value;
    if (reducedMotion) {
      return {
        opacity: p,
        transform: [],
      };
    }
    // Rotate -180deg -> 0deg so text finishes upright and is never mirrored mid-flip
    const rotateDeg = interpolate(p, [0, 1], [-180, 0]);
    return {
      opacity: p >= 0.5 ? 1 : 0,
      transform: [{ perspective: 1000 }, { rotateY: `${rotateDeg}deg` }],
    };
  });

  const faceBaseStyle = {
    backgroundColor: tokens.colors.surface,
    borderColor: tokens.colors.border,
    borderRadius: tokens.radii.lg,
  };

  return (
    <View style={styles.cardStage}>
      {/* Front Face */}
      <Animated.View
        pointerEvents={flipped ? 'none' : 'auto'}
        accessibilityElementsHidden={flipped}
        importantForAccessibility={flipped ? 'no-hide-descendants' : 'yes'}
        style={[
          styles.face,
          styles.backfaceHidden,
          faceBaseStyle,
          frontAnimatedStyle,
        ]}
      >
        <View style={[styles.stripe, { backgroundColor: subjectColor }]} />
        <View style={styles.chipRow}>
          <SubjectChip name={subjectName} color={subjectColor} />
        </View>
        <ScrollView
          style={styles.bodyScroll}
          contentContainerStyle={styles.bodyScrollContent}
          showsVerticalScrollIndicator
          bounces={false}
        >
          <Pressable
            onPress={onFlip}
            disabled={flipped}
            accessibilityRole="button"
            accessibilityLabel={`${card.front}. Double tap to flip`}
            style={styles.frontTapArea}
          >
            <Text variant="title" color="text" style={styles.centeredText}>
              {card.front}
            </Text>
          </Pressable>
        </ScrollView>
      </Animated.View>

      {/* Back Face */}
      <Animated.View
        pointerEvents={flipped ? 'auto' : 'none'}
        accessibilityElementsHidden={!flipped}
        importantForAccessibility={flipped ? 'yes' : 'no-hide-descendants'}
        accessibilityLabel={`Question: ${card.front}. Answer: ${card.back}`}
        style={[
          styles.face,
          styles.backfaceHidden,
          faceBaseStyle,
          backAnimatedStyle,
        ]}
      >
        <View style={[styles.stripe, { backgroundColor: subjectColor }]} />
        <View style={styles.chipRow}>
          <SubjectChip name={subjectName} color={subjectColor} />
        </View>
        <ScrollView
          style={styles.bodyScroll}
          contentContainerStyle={styles.bodyScrollContent}
          showsVerticalScrollIndicator
          bounces={false}
        >
          <Text variant="body" color="textMuted" style={styles.backQuestion}>
            {card.front}
          </Text>
          <View
            style={[
              styles.divider,
              { backgroundColor: tokens.colors.border },
            ]}
          />
          <Text
            variant="title"
            color={isDark ? 'primary' : 'text'}
            style={styles.backAnswer}
          >
            {card.back}
          </Text>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  cardStage: {
    flex: 1,
    minHeight: 240,
    maxHeight: 420,
    width: '100%',
  },
  face: {
    ...StyleSheet.absoluteFill,
    borderWidth: 1,
    overflow: 'hidden',
  },
  backfaceHidden: {
    backfaceVisibility: 'hidden',
  },
  stripe: {
    height: 6,
    width: '100%',
  },
  chipRow: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    alignItems: 'flex-start',
  },
  bodyScroll: {
    flex: 1,
  },
  bodyScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
  },
  frontTapArea: {
    flexGrow: 1,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  centeredText: {
    textAlign: 'center',
  },
  backQuestion: {
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  divider: {
    height: 1,
    width: '100%',
    borderRadius: radii.sm,
    marginBottom: spacing.lg,
  },
  backAnswer: {
    textAlign: 'center',
  },
});
