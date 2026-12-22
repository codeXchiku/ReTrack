import React, { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '@/core/theme';
import { CheckIcon } from '@/core/ui/icons';

export interface TodoCheckboxProps {
  checked: boolean;
  onToggle: () => void;
  disabled?: boolean;
  size?: number;
  accessibilityLabel: string;
}

/**
 * Accessible 44dp checkbox with a 150ms Reanimated tick transition respecting reduced motion.
 */
export function TodoCheckbox({
  checked,
  onToggle,
  disabled = false,
  size = 22,
  accessibilityLabel,
}: TodoCheckboxProps): React.JSX.Element {
  const { tokens } = useTheme();
  const progress = useSharedValue(checked ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(checked ? 1 : 0, {
      duration: 150,
      reduceMotion: ReduceMotion.System,
    });
  }, [checked, progress]);

  const checkAnimatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: 0.65 + progress.value * 0.35 }],
  }));

  const dynamicBoxStyle = {
    width: size,
    height: size,
    borderRadius: tokens.radii.sm,
    borderColor: checked ? tokens.colors.success : tokens.colors.border,
    ...(checked ? { backgroundColor: tokens.colors.success } : null),
  };

  return (
    <Pressable
      onPress={onToggle}
      disabled={disabled}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.touchArea,
        { opacity: pressed ? 0.75 : 1 },
      ]}
    >
      <Animated.View style={[styles.box, dynamicBoxStyle]}>
        <Animated.View style={checkAnimatedStyle}>
          <CheckIcon color={tokens.colors.onPrimary} size={Math.round(size * 0.64)} />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touchArea: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  box: {
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
