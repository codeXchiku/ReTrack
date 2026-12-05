import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  type SharedValue,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Line, Rect } from 'react-native-svg';
import { spacing, useTheme } from '@/core/theme';
import { Text } from '@/core/ui';
import type { WeekBar } from '../logic/aggregate';
import {
  BAR_CHART_HEIGHT,
  buildBarAccessibilityLabel,
  buildWeekBarGeometries,
  buildWeekChartAccessibilityLabel,
  formatBarTooltip,
  type WeekBarGeometry,
} from '../logic/chartGeometry';

const AnimatedRect = Animated.createAnimatedComponent(Rect);
const TOOLTIP_AUTO_HIDE_MS = 4000;
const BAR_GROW_DURATION_MS = 350;

export interface WeekBarChartProps {
  bars: readonly WeekBar[];
  weekTotalSecs: number;
}

interface BarRectProps {
  x: number;
  width: number;
  targetHeight: number;
  chartHeight: number;
  fill: string;
  opacity: number;
  cornerRadius: number;
  growth: SharedValue<number>;
  isFuture: boolean;
}

function BarRect({
  x,
  width,
  targetHeight,
  chartHeight,
  fill,
  opacity,
  cornerRadius,
  growth,
  isFuture,
}: BarRectProps): React.JSX.Element {
  const animatedTarget = useSharedValue(targetHeight);

  useEffect(() => {
    animatedTarget.value = targetHeight;
  }, [animatedTarget, targetHeight]);

  const animatedProps = useAnimatedProps(() => {
    const h = isFuture
      ? animatedTarget.value
      : Math.max(0, animatedTarget.value * growth.value);
    return {
      y: chartHeight - h,
      height: h,
    };
  });

  return (
    <AnimatedRect
      x={x}
      width={width}
      rx={cornerRadius}
      ry={cornerRadius}
      fill={fill}
      opacity={opacity}
      animatedProps={animatedProps}
    />
  );
}

/**
 * Pure props-driven 7-day bar chart built with react-native-svg and Reanimated.
 */
export function WeekBarChart({
  bars,
  weekTotalSecs,
}: WeekBarChartProps): React.JSX.Element {
  const { tokens } = useTheme();
  const [chartWidth, setChartWidth] = useState(280);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reanimatedReduced = useReducedMotion();
  const [osReducedMotion, setOsReducedMotion] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (active) {
          setOsReducedMotion(enabled);
        }
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      enabled => {
        setOsReducedMotion(enabled);
      },
    );

    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  const reducedMotion = Boolean(reanimatedReduced || osReducedMotion);
  const growth = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      growth.value = 1;
      return;
    }

    growth.value = withTiming(1, {
      duration: BAR_GROW_DURATION_MS,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
  }, [growth, reducedMotion]);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
      }
    };
  }, []);

  const geometries: WeekBarGeometry[] = useMemo(
    () => buildWeekBarGeometries(bars, BAR_CHART_HEIGHT),
    [bars],
  );

  const summaryLabel = useMemo(
    () => buildWeekChartAccessibilityLabel(bars, weekTotalSecs),
    [bars, weekTotalSecs],
  );

  const handlePressBar = (index: number) => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }

    setSelectedIndex(prev => {
      if (prev === index) {
        return null;
      }
      dismissTimerRef.current = setTimeout(() => {
        setSelectedIndex(null);
        dismissTimerRef.current = null;
      }, TOOLTIP_AUTO_HIDE_MS);
      return index;
    });
  };

  const selectedGeometry =
    selectedIndex !== null ? geometries[selectedIndex] : undefined;

  const columnCount = Math.max(1, geometries.length);
  const colWidth = chartWidth / columnCount;
  const barWidth = Math.max(12, Math.min(28, colWidth * 0.56));
  const barRadius = Math.min(tokens.radii.sm / 2, barWidth / 2);

  return (
    <View>
      <View style={styles.tooltipSlot}>
        {selectedGeometry !== undefined && selectedIndex !== null ? (
          <View
            accessibilityLiveRegion="polite"
            accessibilityLabel={formatBarTooltip(
              selectedGeometry.bar,
              selectedIndex,
            )}
            style={[
              styles.tooltipPill,
              {
                backgroundColor: tokens.colors.surfaceAlt,
                borderColor: tokens.colors.border,
                borderRadius: tokens.radii.pill,
                paddingHorizontal: tokens.spacing.md,
                paddingVertical: tokens.spacing.xs,
              },
            ]}
          >
            <Text variant="caption" color="text">
              {formatBarTooltip(selectedGeometry.bar, selectedIndex)}
            </Text>
          </View>
        ) : null}
      </View>

      <View
        style={styles.chartArea}
        onLayout={e => {
          const nextWidth = Math.floor(e.nativeEvent.layout.width);
          if (nextWidth > 0) {
            setChartWidth(nextWidth);
          }
        }}
      >
        <View
          accessible
          accessibilityRole="summary"
          accessibilityLabel={summaryLabel}
        >
          <Svg width={chartWidth} height={BAR_CHART_HEIGHT}>
            <Line
              x1={0}
              y1={BAR_CHART_HEIGHT - 1}
              x2={chartWidth}
              y2={BAR_CHART_HEIGHT - 1}
              stroke={tokens.colors.border}
              strokeWidth={1}
            />
            {geometries.map((item, idx) => {
              const x = idx * colWidth + (colWidth - barWidth) / 2;
              const fill =
                item.role === 'today'
                  ? tokens.colors.focus
                  : item.role === 'future'
                    ? tokens.colors.textMuted
                    : tokens.colors.accent;
              const opacity = item.role === 'future' ? 0.45 : 1;

              return (
                <BarRect
                  key={item.bar.day}
                  x={x}
                  width={barWidth}
                  targetHeight={item.height}
                  chartHeight={BAR_CHART_HEIGHT}
                  fill={fill}
                  opacity={opacity}
                  cornerRadius={barRadius}
                  growth={growth}
                  isFuture={item.bar.isFuture}
                />
              );
            })}
          </Svg>
        </View>

        <View style={styles.labelsRow}>
          {geometries.map((item, idx) => {
            const isSelected = selectedIndex === idx;
            return (
              <View key={item.bar.day} style={styles.labelCell}>
                <Text
                  variant="caption"
                  color={
                    item.bar.isToday || isSelected ? 'text' : 'textMuted'
                  }
                  style={
                    item.bar.isToday || isSelected
                      ? styles.boldLabel
                      : undefined
                  }
                >
                  {item.bar.label}
                </Text>
              </View>
            );
          })}
        </View>

        <View
          style={[StyleSheet.absoluteFill, styles.touchOverlay]}
          pointerEvents="box-none"
        >
          {geometries.map((item, idx) => (
            <Pressable
              key={item.bar.day}
              style={styles.touchColumn}
              hitSlop={4}
              onPress={() => handlePressBar(idx)}
              accessibilityRole="button"
              accessibilityLabel={buildBarAccessibilityLabel(item.bar, idx)}
              accessibilityState={{ selected: selectedIndex === idx }}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tooltipSlot: {
    minHeight: 28,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  tooltipPill: {
    borderWidth: 1,
  },
  chartArea: {
    position: 'relative',
  },
  labelsRow: {
    flexDirection: 'row',
    marginTop: spacing.xs,
  },
  labelCell: {
    flex: 1,
    alignItems: 'center',
  },
  boldLabel: {
    fontWeight: '700',
  },
  touchOverlay: {
    flexDirection: 'row',
  },
  touchColumn: {
    flex: 1,
    minHeight: 44,
  },
});
