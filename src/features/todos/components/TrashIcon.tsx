import React from 'react';
import Svg, { Path } from 'react-native-svg';

export interface TrashIconProps {
  color?: string;
  size?: number;
  strokeWidth?: number;
}

/**
 * Simple 24x24 outline trash icon matching core UI icon stroke style.
 */
export function TrashIcon({
  color = '#FFFFFF',
  size = 20,
  strokeWidth = 2,
}: TrashIconProps): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6M10 11v6M14 11v6"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
