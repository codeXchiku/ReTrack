import React, { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { spacing, useTheme } from '@/core/theme';
import { Text } from '@/core/ui';
import { ChevronIcon } from '@/core/ui/icons';
import type { Subject } from '@/features/subjects';
import { formatSubjectCardCounts } from '../logic/cardStatus';

export const LIBRARY_ROW_BASE_HEIGHT = 76;
export const LIBRARY_ROW_GAP = 10;

export interface LibrarySubjectRowProps {
  subject: Subject;
  totalCount: number;
  dueCount: number;
  rowHeight: number;
  onPress: (subjectId: string) => void;
}

function LibrarySubjectRowBase({
  subject,
  totalCount,
  dueCount,
  rowHeight,
  onPress,
}: LibrarySubjectRowProps): React.JSX.Element {
  const { tokens } = useTheme();
  const countsText = formatSubjectCardCounts(totalCount, dueCount);

  const handlePress = useCallback(() => {
    onPress(subject.id);
  }, [onPress, subject.id]);

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={`${subject.name}, ${countsText}`}
      style={({ pressed }) => [
        styles.row,
        {
          height: rowHeight,
          backgroundColor: pressed
            ? tokens.colors.surfaceAlt
            : tokens.colors.surface,
          borderColor: tokens.colors.border,
          borderRadius: tokens.radii.md,
        },
      ]}
    >
      <View
        style={[
          styles.colorBar,
          {
            backgroundColor: subject.color,
            borderRadius: tokens.radii.pill,
          },
        ]}
      />
      <View style={styles.textColumn}>
        <Text
          variant="heading"
          color="text"
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {subject.name}
        </Text>
        <Text
          variant="caption"
          color={dueCount > 0 ? 'primary' : 'textMuted'}
          numberOfLines={1}
          style={styles.countsText}
        >
          {countsText}
        </Text>
      </View>
      <ChevronIcon
        direction="right"
        size={20}
        color={tokens.colors.textMuted}
      />
    </Pressable>
  );
}

export const LibrarySubjectRow = React.memo(LibrarySubjectRowBase);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    minHeight: 44,
  },
  colorBar: {
    width: 6,
    height: 36,
    marginRight: spacing.md,
  },
  textColumn: {
    flex: 1,
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  countsText: {
    marginTop: spacing.xs,
  },
});
