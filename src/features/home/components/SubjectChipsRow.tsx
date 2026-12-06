import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { navigateToScreen } from '@/core/navigation';
import { spacing } from '@/core/theme';
import { Chip, Text } from '@/core/ui';
import { type Subject, SubjectChip } from '@/features/subjects';

export interface SubjectChipsRowProps {
  subjects: Subject[];
  selectedSubjectId: string | null;
  onSelectSubject: (subjectId: string | null) => void;
}

/**
 * Horizontal scrollable row of subject chips for quick Home selection, ending with "+ Add".
 */
export function SubjectChipsRow({
  subjects,
  selectedSubjectId,
  onSelectSubject,
}: SubjectChipsRowProps): React.JSX.Element {
  const handlePressSubject = (id: string) => {
    onSelectSubject(selectedSubjectId === id ? null : id);
  };

  return (
    <View style={styles.section}>
      <Text variant="caption" color="textMuted" style={styles.sectionTitle}>
        SUBJECTS
      </Text>

      {subjects.length === 0 ? (
        <View style={styles.emptyRow}>
          <Text variant="body" color="textMuted" style={styles.emptyText}>
            Add a subject to tag your sessions
          </Text>
          <Chip
            label="+ Add"
            onPress={() => navigateToScreen('ManageSubjects')}
            accessibilityLabel="Add subject"
            style={styles.addChip}
          />
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {subjects.map(subject => (
            <SubjectChip
              key={subject.id}
              name={subject.name}
              color={subject.color}
              selected={selectedSubjectId === subject.id}
              onPress={() => handlePressSubject(subject.id)}
              style={styles.chipSpacing}
            />
          ))}
          <Chip
            label="+ Add"
            onPress={() => navigateToScreen('ManageSubjects')}
            accessibilityLabel="Add subject"
            style={styles.addChip}
          />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: spacing.xl,
  },
  sectionTitle: {
    letterSpacing: 0.6,
    fontWeight: '600',
    marginBottom: spacing.sm,
  },
  scrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  chipSpacing: {
    marginRight: spacing.sm,
    minHeight: 44,
  },
  addChip: {
    minHeight: 44,
  },
  emptyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  emptyText: {
    flex: 1,
  },
});
