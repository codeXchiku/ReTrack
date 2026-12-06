import React, { type ReactNode, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '@/core/theme';

export type BottomSheetProps = {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  inline?: boolean;
  snapResetSignal?: number;
};

const DISMISS_THRESHOLD = 120;

/**
 * Bottom sheet with dimmed backdrop, drag-down dismissal, and keyboard avoidance.
 * Supports optional `inline` rendering inside a transparentModal navigation screen.
 */
export function BottomSheet({
  visible,
  onClose,
  children,
  style,
  accessibilityLabel = 'Bottom sheet',
  inline = false,
  snapResetSignal = 0,
}: BottomSheetProps): React.JSX.Element | null {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const [isRendered, setIsRendered] = useState(visible);

  const translateY = useSharedValue(500);
  const backdropOpacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      setIsRendered(true);
      translateY.value = withTiming(0, {
        duration: 250,
        reduceMotion: ReduceMotion.System,
      });
      backdropOpacity.value = withTiming(1, {
        duration: 250,
        reduceMotion: ReduceMotion.System,
      });
    } else if (isRendered) {
      backdropOpacity.value = withTiming(0, {
        duration: 200,
        reduceMotion: ReduceMotion.System,
      });
      translateY.value = withTiming(
        600,
        {
          duration: 200,
          reduceMotion: ReduceMotion.System,
        },
        finished => {
          if (finished) {
            runOnJS(setIsRendered)(false);
          }
        },
      );
    }
  }, [visible, isRendered, translateY, backdropOpacity]);

  useEffect(() => {
    if (visible && snapResetSignal > 0) {
      translateY.value = withTiming(0, {
        duration: 200,
        reduceMotion: ReduceMotion.System,
      });
    }
  }, [snapResetSignal, visible, translateY]);

  const panGesture = Gesture.Pan()
    .onUpdate(e => {
      if (e.translationY > 0) {
        translateY.value = e.translationY;
      }
    })
    .onEnd(e => {
      if (e.translationY > DISMISS_THRESHOLD || e.velocityY > 600) {
        runOnJS(onClose)();
      } else {
        translateY.value = withTiming(0, {
          duration: 200,
          reduceMotion: ReduceMotion.System,
        });
      }
    });

  const animatedBackdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const animatedSheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  if (!isRendered) {
    return null;
  }

  const sheetBody = (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Dimmed backdrop */}
      <Animated.View
        style={[styles.backdrop, animatedBackdropStyle]}
        pointerEvents="auto"
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Dismiss bottom sheet"
        />
      </Animated.View>

      {/* Sheet content wrapped in KeyboardAvoidingView */}
      <KeyboardAvoidingView
        behavior="padding"
        style={styles.keyboardContainer}
        pointerEvents="box-none"
      >
        <Animated.View
          accessibilityLabel={accessibilityLabel}
          style={[
            styles.sheet,
            animatedSheetStyle,
            {
              backgroundColor: tokens.colors.surface,
              borderTopLeftRadius: tokens.radii.lg,
              borderTopRightRadius: tokens.radii.lg,
              borderColor: tokens.colors.border,
              paddingBottom: Math.max(24, insets.bottom),
            },
            style,
          ]}
        >
          {/* Grab handle — drag down from here to dismiss without blocking inner ScrollViews */}
          <GestureDetector gesture={panGesture}>
            <Animated.View style={styles.handleContainer} collapsable={false}>
              <View
                style={[
                  styles.handle,
                  { backgroundColor: tokens.colors.surfaceAlt },
                ]}
              />
            </Animated.View>
          </GestureDetector>
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );

  if (inline) {
    return sheetBody;
  }

  return (
    <Modal
      transparent
      visible={isRendered}
      onRequestClose={onClose}
      animationType="none"
      statusBarTranslucent
    >
      {sheetBody}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    zIndex: 100,
  },
  keyboardContainer: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'flex-end',
    zIndex: 101,
  },
  sheet: {
    width: '100%',
    paddingHorizontal: 20,
    paddingBottom: 24,
    borderTopWidth: 1,
    maxHeight: '85%',
  },
  handleContainer: {
    width: '100%',
    height: 36,
    backgroundColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
  },
});
