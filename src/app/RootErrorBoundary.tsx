import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text as RNText, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { darkPalette, radii, spacing, typography } from '@/core/theme';
import { log } from '@/core/utils';

export interface RootErrorBoundaryProps {
  children: ReactNode;
  onRestart?: () => void;
}

interface RootErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

interface FallbackViewProps {
  error: Error | null;
  onRestart: () => void;
}

function FallbackView({ error, onRestart }: FallbackViewProps): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const isDev = typeof __DEV__ !== 'undefined' && __DEV__;

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: Math.max(spacing.xl, insets.top),
          paddingBottom: Math.max(spacing.xl, insets.bottom),
          paddingLeft: Math.max(spacing.xl, insets.left),
          paddingRight: Math.max(spacing.xl, insets.right),
        },
      ]}
      accessibilityLabel="Unexpected error screen"
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          <RNText
            accessibilityRole="header"
            style={[typography.title, styles.title]}
          >
            Something went wrong
          </RNText>
          <RNText style={[typography.body, styles.subtitle]}>
            An unexpected error occurred. Your saved study data is safe offline.
          </RNText>

          {isDev && error ? (
            <View style={styles.devBox}>
              <RNText style={[typography.caption, styles.devErrorText]}>
                {error.message || String(error)}
              </RNText>
            </View>
          ) : null}

          <Pressable
            onPress={onRestart}
            accessibilityRole="button"
            accessibilityLabel="Restart app"
            style={({ pressed }) => [
              styles.restartButton,
              { opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <RNText style={[typography.heading, styles.restartLabel]}>
              Restart app
            </RNText>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

/**
 * Root React error boundary catching render/lifecycle crashes above AppProviders.
 */
export class RootErrorBoundary extends Component<
  RootErrorBoundaryProps,
  RootErrorBoundaryState
> {
  override state: RootErrorBoundaryState = {
    hasError: false,
    error: null,
  };

  static getDerivedStateFromError(error: Error): RootErrorBoundaryState {
    return {
      hasError: true,
      error,
    };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    log.error('[RootErrorBoundary] Uncaught render error:', error, info);
  }

  private handleRestart = (): void => {
    this.setState({ hasError: false, error: null });
    this.props.onRestart?.();
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <FallbackView
          error={this.state.error}
          onRestart={this.handleRestart}
        />
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: darkPalette.background,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: darkPalette.surface,
    borderColor: darkPalette.border,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.xxl,
    alignItems: 'center',
  },
  title: {
    color: darkPalette.text,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  subtitle: {
    color: darkPalette.textMuted,
    textAlign: 'center',
    marginBottom: spacing.xl,
  },
  devBox: {
    width: '100%',
    backgroundColor: darkPalette.surfaceAlt,
    borderRadius: radii.sm,
    padding: spacing.md,
    marginBottom: spacing.xl,
  },
  devErrorText: {
    color: darkPalette.danger,
    textAlign: 'left',
  },
  restartButton: {
    minHeight: 48,
    minWidth: 180,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    backgroundColor: darkPalette.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  restartLabel: {
    color: darkPalette.onPrimary,
  },
});
