import React, { Children, type ReactNode } from 'react';
import {
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import { spacing, useTheme } from '@/core/theme';
import { Card } from './Card';
import { Text } from './Text';

export type SettingsSectionProps = {
  title: string;
  children: ReactNode;
  footer?: string;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

/**
 * Grouped settings section with a section heading and bordered card container
 * that renders subtle dividers between child rows.
 */
export function SettingsSection({
  title,
  children,
  footer,
  style,
  accessibilityLabel,
}: SettingsSectionProps): React.JSX.Element {
  const { tokens } = useTheme();
  const items = Children.toArray(children).filter(Boolean);

  return (
    <View
      style={[styles.container, style]}
      accessibilityLabel={accessibilityLabel ?? title}
    >
      <Text
        variant="caption"
        color="textMuted"
        accessibilityRole="header"
        style={styles.title}
      >
        {title.toUpperCase()}
      </Text>
      <Card style={styles.card}>
        {items.map((child, index) => (
          <React.Fragment key={index}>
            {index > 0 ? (
              <View
                style={[
                  styles.divider,
                  { backgroundColor: tokens.colors.border },
                ]}
              />
            ) : null}
            {child}
          </React.Fragment>
        ))}
      </Card>
      {footer ? (
        <Text variant="caption" color="textMuted" style={styles.footer}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.lg,
  },
  title: {
    letterSpacing: 0.6,
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  card: {
    padding: 0,
    overflow: 'hidden',
  },
  divider: {
    height: 1,
    marginLeft: spacing.lg,
  },
  footer: {
    marginTop: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
});
