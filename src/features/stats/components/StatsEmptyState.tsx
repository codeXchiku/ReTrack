import React from 'react';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import { useTheme } from '@/core/theme';
import { EmptyState } from '@/core/ui';

export interface StatsEmptyStateProps {
  onStartFocus: () => void;
}

/**
 * Empty state shown on Stats when no sessions and no card reviews exist yet.
 */
export function StatsEmptyState({
  onStartFocus,
}: StatsEmptyStateProps): React.JSX.Element {
  const { tokens } = useTheme();

  const illustration = (
    <Svg
      width={96}
      height={80}
      viewBox="0 0 96 80"
      accessibilityLabel="Progress illustration"
    >
      <Line
        x1={10}
        y1={70}
        x2={86}
        y2={70}
        stroke={tokens.colors.border}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Rect
        x={18}
        y={46}
        width={14}
        height={22}
        rx={tokens.radii.sm / 2}
        fill={tokens.colors.surfaceAlt}
      />
      <Rect
        x={41}
        y={32}
        width={14}
        height={36}
        rx={tokens.radii.sm / 2}
        fill={tokens.colors.accent}
      />
      <Rect
        x={64}
        y={16}
        width={14}
        height={52}
        rx={tokens.radii.sm / 2}
        fill={tokens.colors.primary}
      />
      <Circle cx={71} cy={8} r={4} fill={tokens.colors.focus} />
    </Svg>
  );

  return (
    <EmptyState
      icon={illustration}
      title="Your progress will appear here"
      message="Complete a focus session or review flashcards to track your study stats."
      actionLabel="Start a focus session"
      onAction={onStartFocus}
      accessibilityLabel="Empty stats state"
    />
  );
}
