import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { spacing, useTheme } from '@/core/theme';
import { Text } from '@/core/ui';
import {
  formatStatsDuration,
  type SubjectSplitSegment,
} from '../logic/aggregate';
import { formatSplitPercent } from '../logic/chartGeometry';

const BAR_HEIGHT = 14;

export interface SubjectSplitBarProps {
  segments: readonly SubjectSplitSegment[];
}

/**
 * Horizontal SVG stacked bar displaying weekly time per subject with legend.
 */
export function SubjectSplitBar({
  segments,
}: SubjectSplitBarProps): React.JSX.Element {
  const { tokens } = useTheme();
  const [barWidth, setBarWidth] = useState(280);

  const resolvedSegments = useMemo(
    () =>
      segments.map(seg => {
        const isMutedBucket =
          seg.name === 'Other' || seg.name === 'No subject';
        return {
          ...seg,
          resolvedColor: isMutedBucket ? tokens.colors.textMuted : seg.color,
        };
      }),
    [segments, tokens.colors.textMuted],
  );

  if (resolvedSegments.length === 0) {
    return (
      <Text variant="caption" color="textMuted">
        No study sessions recorded this week yet.
      </Text>
    );
  }

  let cursorX = 0;

  return (
    <View>
      <View
        style={[
          styles.barContainer,
          {
            borderRadius: tokens.radii.pill,
            backgroundColor: tokens.colors.surfaceAlt,
          },
        ]}
        onLayout={e => {
          const nextWidth = Math.floor(e.nativeEvent.layout.width);
          if (nextWidth > 0) {
            setBarWidth(nextWidth);
          }
        }}
        accessible
        accessibilityLabel={resolvedSegments
          .map(
            s =>
              `${s.name}: ${formatStatsDuration(s.secs)}, ${formatSplitPercent(s.fraction)}`,
          )
          .join('. ')}
      >
        <Svg width={barWidth} height={BAR_HEIGHT}>
          {resolvedSegments.map((seg, index) => {
            const x = cursorX;
            const isLast = index === resolvedSegments.length - 1;
            const width = isLast
              ? Math.max(0, barWidth - x)
              : Math.max(0, seg.fraction * barWidth);
            cursorX += width;

            return (
              <Rect
                key={seg.subjectId ?? seg.name}
                x={x}
                y={0}
                width={width}
                height={BAR_HEIGHT}
                fill={seg.resolvedColor}
              />
            );
          })}
        </Svg>
      </View>

      <View style={styles.legend}>
        {resolvedSegments.map(seg => (
          <View key={seg.subjectId ?? seg.name} style={styles.legendRow}>
            <View
              style={[
                styles.dot,
                {
                  backgroundColor: seg.resolvedColor,
                  borderRadius: tokens.radii.pill,
                },
              ]}
            />
            <Text
              variant="body"
              color="text"
              numberOfLines={1}
              style={styles.nameText}
            >
              {seg.name}
            </Text>
            <Text variant="caption" color="textMuted" style={styles.metaText}>
              {formatStatsDuration(seg.secs)} ({formatSplitPercent(seg.fraction)})
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  barContainer: {
    height: BAR_HEIGHT,
    overflow: 'hidden',
    width: '100%',
  },
  legend: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dot: {
    width: 10,
    height: 10,
    flexShrink: 0,
  },
  nameText: {
    flex: 1,
  },
  metaText: {
    flexShrink: 0,
  },
});
