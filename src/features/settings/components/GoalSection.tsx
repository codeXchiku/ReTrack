import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker, {
  type DateTimePickerChangeEvent,
} from '@react-native-community/datetimepicker';
import { spacing, useTheme } from '@/core/theme';
import { formatDuration, today, toDay } from '@/core/time';
import {
  BottomSheet,
  Button,
  SettingsRow,
  SettingsSection,
  Text,
  TextField,
} from '@/core/ui';
import {
  clampGoal,
  clearExam,
  formatExamDateLabel,
  formatExamSummary,
  getDaysLeft,
  isExamPast,
  setDailyGoalMin,
  setExam,
  useDailyGoalMin,
  useExam,
} from '../index';

/**
 * Study goals settings section: Daily study goal stepper sheet and Exam sheet.
 */
export function GoalSection(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { tokens, isDark } = useTheme();
  const goalNumberColor = isDark ? 'primary' : 'text';
  const dailyGoalMin = useDailyGoalMin();
  const exam = useExam();
  const todayStr = today();

  const [goalSheetOpen, setGoalSheetOpen] = useState(false);
  const [examSheetOpen, setExamSheetOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftDate, setDraftDate] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [dateError, setDateError] = useState<string | null>(null);

  const openExamSheet = () => {
    setDraftName(exam.name);
    setDraftDate(exam.date);
    setShowDatePicker(false);
    setDateError(null);
    setExamSheetOpen(true);
  };

  const handleDateChange = (
    _event: DateTimePickerChangeEvent,
    selectedDate: Date,
  ) => {
    setShowDatePicker(Platform.OS === 'ios');
    if (selectedDate) {
      const selectedDayStr = toDay(selectedDate.getTime());
      const daysLeft = getDaysLeft(selectedDayStr, today());
      if (daysLeft === null) {
        setDateError('Exam date cannot be in the past');
      } else {
        setDateError(null);
        setDraftDate(selectedDayStr);
      }
    }
  };

  const handleSaveExam = () => {
    const trimmedDate = draftDate.trim();
    if (trimmedDate && isExamPast(trimmedDate, today())) {
      setDateError('Exam date cannot be in the past');
      return;
    }
    setExam({ name: draftName, date: trimmedDate });
    setExamSheetOpen(false);
  };

  const handleClearExam = () => {
    clearExam();
    setDraftName('');
    setDraftDate('');
    setDateError(null);
    setShowDatePicker(false);
    setExamSheetOpen(false);
  };

  const goalLabel = formatDuration(dailyGoalMin * 60);
  const examSummary = formatExamSummary(exam.name, exam.date, todayStr);
  const pickerInitialDate =
    draftDate && !isExamPast(draftDate, todayStr)
      ? new Date(`${draftDate}T00:00:00`)
      : new Date();

  return (
    <>
      <SettingsSection title="Study goals" accessibilityLabel="Study goals section">
        <SettingsRow
          label="Daily study goal"
          value={goalLabel}
          showChevron
          onPress={() => setGoalSheetOpen(true)}
          accessibilityLabel={`Daily study goal, ${goalLabel}`}
        />
        <SettingsRow
          label="Exam"
          value={examSummary}
          showChevron
          onPress={openExamSheet}
          accessibilityLabel={`Exam, ${examSummary}`}
        />
      </SettingsSection>

      {/* Daily Goal Stepper BottomSheet */}
      <BottomSheet
        visible={goalSheetOpen}
        onClose={() => setGoalSheetOpen(false)}
        accessibilityLabel="Daily study goal sheet"
      >
        <View
          style={[
            styles.sheetContent,
            { paddingBottom: Math.max(spacing.md, insets.bottom) },
          ]}
        >
          <Text variant="title" color="text" accessibilityRole="header">
            Daily study goal
          </Text>
          <Text variant="caption" color="textMuted" style={styles.sheetSubtitle}>
            Choose a daily target from 15 minutes to 12 hours.
          </Text>

          <View style={styles.stepperRow}>
            <Pressable
              onPress={() => setDailyGoalMin(clampGoal(dailyGoalMin - 15))}
              disabled={dailyGoalMin <= 15}
              accessibilityRole="button"
              accessibilityLabel="Decrease daily goal by 15 minutes"
              style={[
                styles.stepperButton,
                {
                  backgroundColor: tokens.colors.surfaceAlt,
                  borderColor: tokens.colors.border,
                  borderRadius: tokens.radii.md,
                },
                dailyGoalMin <= 15 && styles.disabledButton,
              ]}
            >
              <Text variant="title" color="text">
                -
              </Text>
            </Pressable>

            <View style={styles.goalCenter}>
              <Text variant="display" color={goalNumberColor}>
                {goalLabel}
              </Text>
              <Text variant="caption" color="textMuted">
                {dailyGoalMin} minutes / day
              </Text>
            </View>

            <Pressable
              onPress={() => setDailyGoalMin(clampGoal(dailyGoalMin + 15))}
              disabled={dailyGoalMin >= 720}
              accessibilityRole="button"
              accessibilityLabel="Increase daily goal by 15 minutes"
              style={[
                styles.stepperButton,
                {
                  backgroundColor: tokens.colors.surfaceAlt,
                  borderColor: tokens.colors.border,
                  borderRadius: tokens.radii.md,
                },
                dailyGoalMin >= 720 && styles.disabledButton,
              ]}
            >
              <Text variant="title" color="text">
                +
              </Text>
            </Pressable>
          </View>

          <Button
            title="Done"
            variant="primary"
            onPress={() => setGoalSheetOpen(false)}
            accessibilityLabel="Done editing daily goal"
          />
        </View>
      </BottomSheet>

      {/* Exam BottomSheet */}
      <BottomSheet
        visible={examSheetOpen}
        onClose={() => setExamSheetOpen(false)}
        accessibilityLabel="Exam settings sheet"
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          bounces={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.sheetContent,
            { paddingBottom: Math.max(spacing.md, insets.bottom) },
          ]}
        >
          <Text variant="title" color="text" accessibilityRole="header">
            Target exam
          </Text>

          <TextField
            label="Exam name"
            value={draftName}
            onChangeText={setDraftName}
            placeholder="e.g. NEET, UPSC, Finals"
            accessibilityLabel="Exam name input"
          />

          <View style={styles.dateSection}>
            <Button
              title={
                draftDate
                  ? `Date: ${formatExamDateLabel(draftDate)}`
                  : 'Pick exam date'
              }
              variant="secondary"
              onPress={() => setShowDatePicker(true)}
              accessibilityLabel="Pick exam date"
            />
            {dateError ? (
              <Text variant="caption" color="danger" style={styles.errorText}>
                {dateError}
              </Text>
            ) : null}
          </View>

          {showDatePicker && (
            <DateTimePicker
              value={pickerInitialDate}
              mode="date"
              display="default"
              minimumDate={new Date()}
              onValueChange={handleDateChange}
              onDismiss={() => setShowDatePicker(false)}
            />
          )}

          <View style={styles.sheetActions}>
            <Button
              title="Clear exam"
              variant="ghost"
              onPress={handleClearExam}
              accessibilityLabel="Clear exam"
              style={styles.flexButton}
            />
            <Button
              title="Save"
              variant="primary"
              onPress={handleSaveExam}
              accessibilityLabel="Save exam"
              style={styles.flexButton}
            />
          </View>
        </ScrollView>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  sheetContent: {
    gap: spacing.md,
  },
  sheetSubtitle: {
    marginTop: -spacing.xs,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
  },
  stepperButton: {
    width: 56,
    height: 56,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledButton: {
    opacity: 0.4,
  },
  goalCenter: {
    alignItems: 'center',
  },
  dateSection: {
    gap: spacing.xs,
  },
  errorText: {
    marginTop: spacing.xs,
  },
  sheetActions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  flexButton: {
    flex: 1,
  },
});
