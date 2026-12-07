import React from 'react';
import { Text as RNText } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { features } from '@/app/features';
import {
  hapticsEnabledSetting,
  silenceDefaultSetting,
  soundEnabledSetting,
  themeModeSetting,
} from '@/core/prefs';
import {
  clearRegistry,
  getSlotItems,
  registerFeatures,
} from '@/core/registry';
import { ThemeProvider, useTheme } from '@/core/theme';
import { log } from '@/core/utils/log';
import { clearExam, setDailyGoalMin, setExam, useDailyGoalMin, useExam } from '@/features/settings';
import { GoalSection } from '../src/features/settings/components/GoalSection';
import { FeedbackSection } from '../src/features/settings/components/FeedbackSection';
import { AppearanceSection } from '../src/features/settings/components/AppearanceSection';
import { AboutSection } from '../src/features/settings/components/AboutSection';
import { SettingsScreen } from '../src/features/settings/screens/SettingsScreen';
import { ManageSubjectsSlotRow } from '../src/features/subjects/components/ManageSubjectsSlotRow';

const mockNavigateToScreen = jest.fn();

jest.mock('@/core/navigation', () => ({
  navigateToScreen: (...args: unknown[]) => mockNavigateToScreen(...args),
  navigateTo: jest.fn(),
}));

jest.mock('react-native-safe-area-context', () => {
  const ReactActual = require('react');
  return {
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) =>
      ReactActual.createElement(ReactActual.Fragment, null, children),
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

jest.mock('@react-native-community/datetimepicker', () => {
  const ReactActual = require('react');
  return function MockDateTimePicker(props: Record<string, unknown>) {
    return ReactActual.createElement('MockDateTimePicker', props);
  };
});

function renderWithTheme(node: React.ReactElement) {
  return ReactTestRenderer.create(
    <GestureHandlerRootView>
      <ThemeProvider>{node}</ThemeProvider>
    </GestureHandlerRootView>,
  );
}

describe('SD-025 Settings page & sections', () => {
  beforeEach(() => {
    clearRegistry();
    registerFeatures(features);
    mockNavigateToScreen.mockClear();
    setDailyGoalMin(120);
    clearExam();
    hapticsEnabledSetting.set(true);
    soundEnabledSetting.set(true);
    silenceDefaultSetting.set(true);
    themeModeSetting.set('dark');
  });

  afterEach(() => {
    clearRegistry();
  });

  it('registers all built-in settings.sections in expected relative order', () => {
    const items = getSlotItems('settings.sections');
    const summary = items.map(item => ({ id: item.id, order: item.order }));

    // Extension slot remains open to new features; verify monotonic order and built-in section order.
    for (let i = 1; i < summary.length; i += 1) {
      expect(summary[i]!.order).toBeGreaterThanOrEqual(summary[i - 1]!.order);
    }

    const expectedBuiltIns = [
      { id: 'settings.goal', order: 5 },
      { id: 'silence.section', order: 10 },
      { id: 'subjects.manage', order: 20 },
      { id: 'settings.feedback', order: 30 },
      { id: 'settings.appearance', order: 40 },
      { id: 'backup.section', order: 50 },
      { id: 'settings.about', order: 90 },
    ];
    expect(summary).toEqual(expect.arrayContaining(expectedBuiltIns));

    const indices = expectedBuiltIns.map(expected =>
      summary.findIndex(item => item.id === expected.id),
    );
    for (let i = 1; i < indices.length; i += 1) {
      expect(indices[i]).toBeGreaterThan(indices[i - 1]!);
    }
  });

  it('SettingsScreen renders all sections in order plus offline footer', async () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = renderWithTheme(<SettingsScreen />);
    });

    const renderedText = JSON.stringify(renderer.toJSON());
    const idxGoals = renderedText.indexOf('STUDY GOALS');
    const idxSilence = renderedText.indexOf('SILENCE');
    const idxSubjects = renderedText.indexOf('SUBJECTS');
    const idxFeedback = renderedText.indexOf('FEEDBACK');
    const idxAppearance = renderedText.indexOf('APPEARANCE');
    const idxAbout = renderedText.indexOf('ABOUT');
    const idxFooter = renderedText.indexOf('v0.0.1 - 100% offline - no account');

    expect(idxGoals).toBeGreaterThan(-1);
    expect(idxSilence).toBeGreaterThan(idxGoals);
    expect(idxSubjects).toBeGreaterThan(idxSilence);
    expect(idxFeedback).toBeGreaterThan(idxSubjects);
    expect(idxAppearance).toBeGreaterThan(idxFeedback);
    expect(idxAbout).toBeGreaterThan(idxAppearance);
    expect(idxFooter).toBeGreaterThan(idxAbout);

    await act(async () => {
      renderer.unmount();
    });
  });

  it('GoalSection clamps daily goal 15m..12h and updates sibling readers live', async () => {
    let observedGoal = 0;
    let observedExamName = '';
    function SiblingReader() {
      observedGoal = useDailyGoalMin();
      observedExamName = useExam().name;
      return <RNText>{`${observedGoal}:${observedExamName}`}</RNText>;
    }

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = renderWithTheme(
        <>
          <GoalSection />
          <SiblingReader />
        </>,
      );
    });

    const goalRow = renderer.root.findByProps({
      accessibilityLabel: 'Daily study goal, 2h',
    });
    await act(async () => {
      goalRow.props.onPress();
    });

    const decBtn = renderer.root.findByProps({
      accessibilityLabel: 'Decrease daily goal by 15 minutes',
    });
    const incBtn = renderer.root.findByProps({
      accessibilityLabel: 'Increase daily goal by 15 minutes',
    });

    await act(async () => {
      decBtn.props.onPress();
    });
    expect(observedGoal).toBe(105);

    await act(async () => {
      incBtn.props.onPress();
    });
    expect(observedGoal).toBe(120);

    // Clamp at min 15m
    await act(async () => {
      setDailyGoalMin(15);
    });
    const decAtMin = renderer.root.findByProps({
      accessibilityLabel: 'Decrease daily goal by 15 minutes',
    });
    expect(decAtMin.props.disabled).toBe(true);

    // Clamp at max 720m (12h)
    await act(async () => {
      setDailyGoalMin(720);
    });
    const incAtMax = renderer.root.findByProps({
      accessibilityLabel: 'Increase daily goal by 15 minutes',
    });
    expect(incAtMax.props.disabled).toBe(true);
    expect(observedGoal).toBe(720);

    // Exam editing: reject past date, accept future date, display Exam passed, and clear
    const examRow = renderer.root.findByProps({
      accessibilityLabel: 'Exam, Not set',
    });
    await act(async () => {
      examRow.props.onPress();
    });

    const nameInput = renderer.root.findByProps({
      accessibilityLabel: 'Exam name input',
    });
    await act(async () => {
      nameInput.props.onChangeText('NEET');
    });

    const pickBtn = renderer.root.findByProps({
      accessibilityLabel: 'Pick exam date',
    });
    await act(async () => {
      pickBtn.props.onPress();
    });

    const picker = renderer.root.findByType(
      'MockDateTimePicker' as unknown as React.ComponentType<
        Record<string, unknown>
      >,
    );

    // Past date is rejected
    await act(async () => {
      picker.props.onValueChange({}, new Date(2020, 0, 1));
    });
    expect(JSON.stringify(renderer.toJSON())).toContain(
      'Exam date cannot be in the past',
    );

    // Future date is accepted & saved
    const futureDate = new Date(2099, 4, 14);
    await act(async () => {
      picker.props.onValueChange({}, futureDate);
    });
    const saveBtn = renderer.root.findByProps({
      accessibilityLabel: 'Save exam',
    });
    await act(async () => {
      saveBtn.props.onPress();
    });
    expect(observedExamName).toBe('NEET');

    // Past exam shows "Exam passed" and Clear resets it
    await act(async () => {
      setExam({ name: 'NEET', date: '2020-01-01' });
    });
    expect(JSON.stringify(renderer.toJSON())).toContain('NEET - Exam passed');

    const passedRow = renderer.root.findByProps({
      accessibilityLabel: 'Exam, NEET - Exam passed',
    });
    await act(async () => {
      passedRow.props.onPress();
    });
    const clearBtn = renderer.root.findByProps({
      accessibilityLabel: 'Clear exam',
    });
    await act(async () => {
      clearBtn.props.onPress();
    });
    expect(observedExamName).toBe('');
    expect(JSON.stringify(renderer.toJSON())).toContain('Not set');

    await act(async () => {
      renderer.unmount();
    });
  });

  it('FeedbackSection toggles Vibration and Alert sound prefs', async () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = renderWithTheme(<FeedbackSection />);
    });

    const switches = renderer.root.findAllByProps({
      accessibilityRole: 'switch',
    });
    const vibSwitch = switches.find(
      n =>
        n.props.accessibilityLabel === 'Vibration' &&
        typeof n.props.onPress === 'function',
    )!;
    const soundSwitch = switches.find(
      n =>
        n.props.accessibilityLabel === 'Alert sound' &&
        typeof n.props.onPress === 'function',
    )!;

    await act(async () => {
      vibSwitch.props.onPress();
      soundSwitch.props.onPress();
    });

    expect(hapticsEnabledSetting.get()).toBe(false);
    expect(soundEnabledSetting.get()).toBe(false);

    await act(async () => {
      renderer.unmount();
    });
  });

  it('AppearanceSection switches System/Dark/Light immediately', async () => {
    let latestIsDark = true;
    function ThemeObserver() {
      latestIsDark = useTheme().isDark;
      return null;
    }

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = renderWithTheme(
        <>
          <AppearanceSection />
          <ThemeObserver />
        </>,
      );
    });

    expect(latestIsDark).toBe(true);

    const lightBtn = renderer.root.findByProps({ accessibilityLabel: 'Light' });
    await act(async () => {
      lightBtn.props.onPress();
    });
    expect(themeModeSetting.get()).toBe('light');
    expect(latestIsDark).toBe(false);

    const sysBtn = renderer.root.findByProps({ accessibilityLabel: 'System' });
    await act(async () => {
      sysBtn.props.onPress();
    });
    expect(themeModeSetting.get()).toBe('system');

    await act(async () => {
      renderer.unmount();
    });
  });

  it('ManageSubjectsSlotRow navigates and AboutSection opens storage info sheet', async () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = renderWithTheme(
        <>
          <ManageSubjectsSlotRow />
          <AboutSection />
        </>,
      );
    });

    const manageRow = renderer.root.findByProps({
      accessibilityLabel: 'Manage subjects',
    });
    await act(async () => {
      manageRow.props.onPress();
    });
    expect(mockNavigateToScreen).toHaveBeenCalledWith('ManageSubjects');

    const storageRow = renderer.root.findByProps({
      accessibilityLabel: 'How your data is stored',
    });
    await act(async () => {
      storageRow.props.onPress();
    });
    expect(JSON.stringify(renderer.toJSON())).toContain('100% offline');

    await act(async () => {
      renderer.unmount();
    });
  });

  it('isolates a broken settings.sections item inside SlotErrorBoundary', async () => {
    const logSpy = jest.spyOn(log, 'error').mockImplementation(() => {});
    const consoleSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    function BrokenSection(): React.JSX.Element {
      throw new Error('Intentional test boom');
    }

    registerFeatures([
      {
        id: 'brokenTestFeature',
        slots: {
          'settings.sections': [
            {
              id: 'broken.section',
              order: 50,
              component: BrokenSection,
            },
          ],
        },
      },
    ]);

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = renderWithTheme(<SettingsScreen />);
    });

    const rendered = JSON.stringify(renderer.toJSON());
    expect(logSpy).toHaveBeenCalledWith(
      expect.stringContaining('Error rendering item "broken.section"'),
      expect.any(Error),
      expect.anything(),
    );
    expect(rendered).toContain('STUDY GOALS');
    expect(rendered).toContain('ABOUT');

    await act(async () => {
      renderer.unmount();
    });
    consoleSpy.mockRestore();
    logSpy.mockRestore();
  });
});
