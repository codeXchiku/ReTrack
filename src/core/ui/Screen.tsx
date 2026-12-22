import React, {
  createContext,
  type ReactNode,
  useContext,
  useMemo,
} from 'react';
import {
  ScrollView,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/core/theme';

export interface ScreenSafeAreaEdges {
  top?: boolean;
  bottom?: boolean;
  left?: boolean;
  right?: boolean;
}

const DEFAULT_EDGES: Required<ScreenSafeAreaEdges> = {
  top: true,
  bottom: true,
  left: true,
  right: true,
};

const ScreenEdgesContext =
  createContext<Required<ScreenSafeAreaEdges>>(DEFAULT_EDGES);

export interface ScreenEdgesProviderProps extends ScreenSafeAreaEdges {
  children: ReactNode;
}

/**
 * Overrides default safe-area edges applied by nested Screen components
 * inside containers (such as tab navigators) that already render top/bottom bars.
 */
export function ScreenEdgesProvider({
  top,
  bottom,
  left,
  right,
  children,
}: ScreenEdgesProviderProps): React.JSX.Element {
  const parent = useContext(ScreenEdgesContext);
  const value = useMemo<Required<ScreenSafeAreaEdges>>(
    () => ({
      top: top ?? parent.top,
      bottom: bottom ?? parent.bottom,
      left: left ?? parent.left,
      right: right ?? parent.right,
    }),
    [
      top,
      bottom,
      left,
      right,
      parent.top,
      parent.bottom,
      parent.left,
      parent.right,
    ],
  );

  return (
    <ScreenEdgesContext.Provider value={value}>
      {children}
    </ScreenEdgesContext.Provider>
  );
}

export type ScreenProps = {
  children: ReactNode;
  scrollable?: boolean;
  backgroundColor?: string;
  edges?: ScreenSafeAreaEdges;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

/**
 * Screen container with safe-area padding and optional scrolling.
 */
export function Screen({
  children,
  scrollable = false,
  backgroundColor,
  edges,
  style,
  contentContainerStyle,
  accessibilityLabel = 'Screen content',
}: ScreenProps): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const contextEdges = useContext(ScreenEdgesContext);
  const { tokens } = useTheme();

  const resolvedEdges: Required<ScreenSafeAreaEdges> = {
    top: edges?.top ?? contextEdges.top,
    bottom: edges?.bottom ?? contextEdges.bottom,
    left: edges?.left ?? contextEdges.left,
    right: edges?.right ?? contextEdges.right,
  };

  const containerBg = backgroundColor ?? tokens.colors.background;

  const safeStyle: ViewStyle = {
    flex: 1,
    backgroundColor: containerBg,
    paddingTop: resolvedEdges.top ? insets.top : 0,
    paddingBottom: resolvedEdges.bottom ? insets.bottom : 0,
    paddingLeft: resolvedEdges.left ? insets.left : 0,
    paddingRight: resolvedEdges.right ? insets.right : 0,
  };

  if (scrollable) {
    return (
      <View style={safeStyle} accessibilityLabel={accessibilityLabel}>
        <ScrollView
          style={[styles.flex, style]}
          contentContainerStyle={[styles.scrollContent, contentContainerStyle]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      </View>
    );
  }

  return (
    <View
      style={[safeStyle, styles.flex, style]}
      accessibilityLabel={accessibilityLabel}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
});

