import React, { type ReactNode } from 'react';
import {
  Pressable,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import { spacing, useTheme } from '@/core/theme';
import { ChevronIcon } from './icons';
import { Text } from './Text';

export type SettingsRowProps = {
  label: string;
  caption?: string;
  value?: string;
  showChevron?: boolean;
  destructive?: boolean;
  right?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
};

const ROW_MIN_HEIGHT = 48;

/**
 * Standard settings list row supporting optional caption, value + chevron,
 * or custom right control (e.g. Toggle or status chip). Entire row is
 * pressable when `onPress` is provided, with at least a 48dp touch height.
 */
export function SettingsRow({
  label,
  caption,
  value,
  showChevron = false,
  destructive = false,
  right,
  onPress,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  style,
}: SettingsRowProps): React.JSX.Element {
  const { tokens } = useTheme();

  const content = (
    <View style={[styles.row, style]}>
      <View style={styles.labelColumn}>
        <Text
          variant="body"
          color={destructive ? 'danger' : 'text'}
          style={styles.labelText}
        >
          {label}
        </Text>
        {caption ? (
          <Text variant="caption" color="textMuted" style={styles.captionText}>
            {caption}
          </Text>
        ) : null}
      </View>

      {value !== undefined || showChevron || right !== undefined ? (
        <View style={styles.rightColumn}>
          {value !== undefined ? (
            <Text variant="body" color="textMuted" style={styles.valueText}>
              {value}
            </Text>
          ) : null}
          {right}
          {showChevron ? (
            <ChevronIcon
              direction="right"
              size={18}
              color={tokens.colors.textMuted}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={
          accessibilityLabel ?? (value ? `${label}, ${value}` : label)
        }
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled }}
        style={({ pressed }) => [
          pressed && !disabled && { backgroundColor: tokens.colors.surfaceAlt },
          disabled && styles.disabled,
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: ROW_MIN_HEIGHT,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  labelColumn: {
    flex: 1,
    justifyContent: 'center',
  },
  labelText: {
    fontWeight: '500',
  },
  captionText: {
    marginTop: spacing.xs / 2,
  },
  rightColumn: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  valueText: {
    textAlign: 'right',
    flexShrink: 1,
  },
  disabled: {
    opacity: 0.5,
  },
});
