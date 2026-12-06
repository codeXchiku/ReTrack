import React from 'react';
import { Text as RNText } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { clearRegistry, registerFeatures } from '@/core/registry';
import type { FeatureManifest } from '@/core/registry/types';
import { ThemeProvider } from '@/core/theme';
import { focusController, lastConfigSetting, useFocusStore } from '@/features/focus';
import { useSessionsStore } from '@/features/sessions';
import { clearExam, setDailyGoalMin, setExam } from '@/features/settings';
import { useSubjectsStore } from '@/features/subjects';
import { useCardsStore } from '@/features/cards';
import { HomeScreen } from '../src/features/home';

const mockNavigateTo = jest.fn();
const mockNavigateToScreen = jest.fn();
const mockShowToast = jest.fn();

jest.mock('@/core/navigation', () => ({
  navigateTo: (...args: unknown[]) => mockNavigateTo(...args),
  navigateToScreen: (...args: unknown[]) => mockNavigateToScreen(...args),
}));

jest.mock('@/core/ui/toast', () => {
  const actual = jest.requireActual('@/core/ui/toast');
  return {
    ...actual,
    showToast: (...args: unknown[]) => mockShowToast(...args),
  };
});

jest.mock('react-native-safe-area-context', () => {
  const ReactActual = require('react');
  return {
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) =>
      ReactActual.createElement(ReactActual.Fragment, null, children),
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

function renderHome() {
  return ReactTestRenderer.create(
    <GestureHandlerRootView>
      <ThemeProvider>
        <HomeScreen />
      </ThemeProvider>
    </GestureHandlerRootView>,
  );
}

function getAllText(tree: ReactTestRenderer.ReactTestRenderer): string[] {
  return tree.root
    .findAllByType(RNText)
    .map(node => node.props.children)
    .flat()
    .map(String);
}

describe('HomeScreen dashboard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearRegistry();
    focusController._resetForTest();
    lastConfigSetting.set(null);
    setDailyGoalMin(120);
    clearExam();

    useSessionsStore.setState({
      status: 'ready',
      todayFocusedSecs: 0,
      streak: { current: 0, best: 0, todayQualified: false },
    });
    useCardsStore.setState({
      status: 'ready',
      dueCount: 0,
    });
    useSubjectsStore.setState({
      status: 'ready',
      subjects: [],
    });
  });

  let renderedTree: ReactTestRenderer.ReactTestRenderer | null = null;

  const trackTree = (t: ReactTestRenderer.ReactTestRenderer) => {
    renderedTree = t;
    return t;
  };

  afterEach(() => {
    if (renderedTree) {
      act(() => {
        renderedTree?.unmount();
      });
      renderedTree = null;
    }
    act(() => {
      focusController._resetForTest();
    });
    clearRegistry();
  });

  it('renders clean first-launch empty state and starts default Pomodoro on Start tap', () => {
    const startLastSpy = jest.spyOn(focusController, 'startLast');
    let tree!: ReactTestRenderer.ReactTestRenderer;
    act(() => {
      tree = trackTree(renderHome());
    });

    const texts = getAllText(tree);
    expect(texts).toContain('Hey, Aspirant!');
    expect(texts).toContain('0%');
    expect(texts).toContain('0m');
    expect(texts).toContain('of 2h target');
    expect(texts).toContain('0 day streak');
    expect(texts).toContain('All clear');
    expect(texts).toContain('START FOCUS 25:00');
    expect(texts).toContain('No subject | Pomodoro');
    expect(texts).toContain('+ Add');
    expect(texts.some(t => t.includes('EXAM IN') || t === 'TODAY!')).toBe(false);

    const startBtn = tree.root.findByProps({
      accessibilityLabel: 'START FOCUS 25:00, No subject | Pomodoro',
    });
    act(() => {
      startBtn.props.onPress();
    });

    expect(startLastSpy).toHaveBeenCalledTimes(1);
    expect(useFocusStore.getState().active?.config.mode).toBe('pomodoro');
    expect(mockNavigateTo).toHaveBeenCalledWith('focus', 'pomodoro');

    const updatedTexts = getAllText(tree);
    expect(updatedTexts.some(t => t.startsWith('RESUME SESSION - '))).toBe(true);

    startLastSpy.mockRestore();
  });

  it('renders live exam, goal reached, due cards, streak warning, subject selection, navigation & home.dashboard slot', () => {
    const slotManifest: FeatureManifest = {
      id: 'home-slot-test',
      slots: {
        'home.dashboard': [
          {
            id: 'test.widget',
            order: 10,
            component: () => React.createElement(RNText, null, 'Slot Widget Ready'),
          },
        ],
      },
    };
    registerFeatures([slotManifest]);

    // Set future exam, goal reached, streak pending today, due cards, and subjects
    const future = new Date(Date.now() + 10 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    setExam({ name: 'Finals', date: future });
    setDailyGoalMin(60);
    useSessionsStore.setState({
      status: 'ready',
      todayFocusedSecs: 75 * 60,
      streak: { current: 5, best: 8, todayQualified: false },
    });
    useCardsStore.setState({
      status: 'ready',
      dueCount: 12,
    });
    useSubjectsStore.setState({
      status: 'ready',
      subjects: [
        {
          id: 's1',
          name: 'Physics',
          color: '#4F7CFF',
          sort_order: 0,
          created_at: 1000,
        },
      ],
    });

    let tree!: ReactTestRenderer.ReactTestRenderer;
    act(() => {
      tree = trackTree(renderHome());
    });

    const texts = getAllText(tree);
    expect(texts).toContain('100%');
    expect(texts).toContain('Goal reached!');
    expect(texts).toContain('5 day streak');
    expect(texts).toContain('Study 10 min to keep it');
    expect(texts).toContain('12 cards due');
    expect(texts).toContain('Physics');
    expect(texts).toContain('Slot Widget Ready');
    expect(texts.some(t => t.startsWith('EXAM IN '))).toBe(true);

    // Tap subject chip -> updates lastConfig subject and subtitle
    const chip = tree.root.findByProps({ accessibilityLabel: 'Subject Physics' });
    act(() => {
      chip.props.onPress();
    });
    expect(focusController.getLastConfig()?.subjectId).toBe('s1');
    expect(getAllText(tree)).toContain('Physics | Pomodoro');

    // Tile navigations
    const streakTile = tree.root.findByProps({
      accessibilityLabel: '5 day streak, Study 10 min to keep it. Open stats',
    });
    act(() => streakTile.props.onPress());
    expect(mockNavigateTo).toHaveBeenCalledWith('me', 'stats');

    const dueTile = tree.root.findByProps({
      accessibilityLabel: 'Cards due: 12 cards due. Open review',
    });
    act(() => dueTile.props.onPress());
    expect(mockNavigateTo).toHaveBeenCalledWith('cards', 'review');

    const addChip = tree.root.findByProps({ accessibilityLabel: 'Add subject' });
    act(() => addChip.props.onPress());
    expect(mockNavigateToScreen).toHaveBeenCalledWith('ManageSubjects');
  });

  it('shows error toast when focusController.startLast rejects', () => {
    const startLastSpy = jest
      .spyOn(focusController, 'startLast')
      .mockReturnValue({ ok: false, error: 'already_active' });

    let tree!: ReactTestRenderer.ReactTestRenderer;
    act(() => {
      tree = trackTree(renderHome());
    });

    const startBtn = tree.root.findByProps({
      accessibilityLabel: 'START FOCUS 25:00, No subject | Pomodoro',
    });
    act(() => {
      startBtn.props.onPress();
    });

    expect(mockShowToast).toHaveBeenCalledWith(
      'A focus session is already active',
      'error',
    );
    expect(mockNavigateTo).not.toHaveBeenCalled();
    startLastSpy.mockRestore();
  });
});
