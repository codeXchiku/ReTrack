import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { spacing, useTheme } from '@/core/theme';
import { Text } from '@/core/ui';
import type { StreakGridCell } from '../logic/aggregate';

const WEEKDAY_HEADERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;
const CELL_SIZE = 28;
const CELL_INSET = 2;

export interface StreakGridProps {
  grid: readonly (readonly StreakGridCell[])[];
}

/**
 * 4-week Monday..Sunday streak grid drawn with react-native-svg cells.
 */
export function StreakGrid({ grid }: StreakGridProps): React.JSX.Element {
  const { tokens } = useTheme();
  const qualifiedCount = grid
    .flat()
    .filter(cell => cell.qualified && !cell.isFuture).length;

  return (
    <View>
      <View style={styles.headerRow}>
        {WEEKDAY_HEADERS.map((label, idx) => (
          <View key={idx} style={styles.cellWrapper}>
            <Text variant="caption" color="textMuted">
              {label}
            </Text>
          </View>
        ))}
      </View>

      <View
        style={styles.rowsContainer}
        accessible
        accessibilityLabel={`Last ${grid.length} weeks streak grid: ${qualifiedCount} qualified days.`}
      >
        {grid.map((row, rowIndex) => (
          <View key={rowIndex} style={styles.gridRow}>
            {row.map(cell => {
              const fill = cell.isFuture
                ? 'transparent'
                : cell.qualified
                  ? tokens.colors.primary
                  : tokens.colors.surface;

              const stroke = cell.isToday
                ? tokens.colors.text
                : cell.isFuture
                  ? tokens.colors.textMuted
                  : cell.qualified
                    ? tokens.colors.primary
                    : tokens.colors.border;

              const strokeWidth = cell.isToday ? 2 : 1;
              const dashArray = cell.isFuture ? '4,3' : undefined;
              const innerSize = CELL_SIZE - CELL_INSET * 2;
              const radius = tokens.radii.sm / 2;

              return (
                <View
                  key={cell.day}
                  style={styles.cellWrapper}
                  accessibilityLabel={`${cell.day}: ${
                    cell.isFuture
                      ? 'upcoming'
                      : cell.qualified
                        ? 'qualified'
                        : 'not qualified'
                  }${cell.isToday ? ', today' : ''}`}
                >
                  <Svg width={CELL_SIZE} height={CELL_SIZE}>
                    <Rect
                      x={CELL_INSET}
                      y={CELL_INSET}
                      width={innerSize}
                      height={innerSize}
                      rx={radius}
                      ry={radius}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={strokeWidth}
                      strokeDasharray={dashArray}
                      opacity={cell.isFuture ? 0.65 : 1}
                    />
                  </Svg>
                </View>
              );
            })}
          </View>
        ))}
      </View>

      <Text variant="caption" color="textMuted" style={styles.caption}>
        A day counts after 10 minutes of focus.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    marginBottom: spacing.xs,
  },
  rowsContainer: {
    gap: spacing.sm,
  },
  gridRow: {
    flexDirection: 'row',
  },
  cellWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caption: {
    marginTop: spacing.md,
  },
});
