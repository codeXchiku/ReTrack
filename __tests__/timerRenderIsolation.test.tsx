import React from 'react';
import { AppState } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { ThemeProvider } from '@/core/theme';
import { ActiveSessionView } from '@/features/focus/components/ActiveSessionView';
import * as labels from '@/features/focus/logic/labels';
import { buildConfig } from '@/features/focus/logic/presets';
import type { TimerState } from '@/features/focus/logic/types';
import { useFocusStore } from '@/features/focus/store/focusStore';
import { Slot } from '@/core/registry';

jest.mock('@sayem314/react-native-keep-awake', () => ({
  useKeepAwake: jest.fn(),
}));

jest.mock('@/core/registry', () => {
  const actual = jest.requireActual('@/core/registry');
  return {
    ...actual,
    Slot: jest.fn(() => null),
  };
});

let buttonRenderCount = 0;
let progressRingRenderCount = 0;
let roundDotsRenderCount = 0;
jest.mock('@/core/ui', () => {
  const actual = jest.requireActual('@/core/ui');
  const ActualButton = actual.Button;
  const ActualProgressRing = actual.ProgressRing;
  return {
    ...actual,
    Button: (props: React.ComponentProps<typeof ActualButton>) => {
      buttonRenderCount += 1;
      return <ActualButton {...props} />;
    },
    ProgressRing: (props: React.ComponentProps<typeof ActualProgressRing>) => {
      progressRingRenderCount += 1;
      return <ActualProgressRing {...props} />;
    },
  };
});

jest.mock('@/features/focus/components/RoundDots', () => {
  const actual = jest.requireActual(
    '@/features/focus/components/RoundDots',
  );
  const ActualRoundDots = actual.RoundDots;
  return {
    ...actual,
    RoundDots: (props: React.ComponentProps<typeof ActualRoundDots>) => {
      roundDotsRenderCount += 1;
      return <ActualRoundDots {...props} />;
    },
  };
});

describe('ActiveSessionView timer render isolation', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(1_700_000_000_000);
    AppState.currentState = 'active';
    useFocusStore.getState().reset();
    buttonRenderCount = 0;
    progressRingRenderCount = 0;
    roundDotsRenderCount = 0;
  });

  afterEach(() => {
    act(() => {
      useFocusStore.getState().reset();
    });
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('re-renders only the clock subtree across 5 1-second ticks', () => {
    const startAt = Date.now();
    const activeState: TimerState = {
      sessionId: 'sess-iso-1',
      config: buildConfig({ mode: 'pomodoro', focusMs: 25 * 60 * 1000 }),
      status: 'running',
      phase: 'focus',
      round: 1,
      phaseDurationMs: 25 * 60 * 1000,
      segmentStartedAt: startAt,
      startedAt: startAt,
      elapsedBeforeMs: 0,
      focusedMsDone: 0,
      endedAt: null,
      completed: false,
    };

    useFocusStore.setState({ active: activeState, hydrated: true });

    const phaseTitleSpy = jest.spyOn(labels, 'phaseTitle');
    const slotMock = Slot as jest.Mock;
    slotMock.mockClear();

    let tree: ReactTestRenderer.ReactTestRenderer | undefined;
    act(() => {
      tree = ReactTestRenderer.create(
        <ThemeProvider>
          <ActiveSessionView state={activeState} />
        </ThemeProvider>,
      );
    });

    expect(tree).toBeDefined();
    expect(phaseTitleSpy).toHaveBeenCalledTimes(1);
    const initialSlotCalls = slotMock.mock.calls.length;
    expect(initialSlotCalls).toBeGreaterThan(0);
    expect(buttonRenderCount).toBe(2);
    expect(roundDotsRenderCount).toBe(1);
    expect(progressRingRenderCount).toBe(1);

    const getClockText = (): string => {
      const texts = tree!.root.findAll(
        n => n.props.variant === 'timer' && typeof n.props.children === 'string',
      );
      return String(texts[0]?.props.children ?? '');
    };
    expect(getClockText()).toBe('25:00');

    for (let tick = 1; tick <= 5; tick += 1) {
      act(() => {
        jest.advanceTimersByTime(1000);
      });
    }

    expect(getClockText()).toBe('24:55');
    // Clock subtree ticked 5 times (1 -> 6), while parent/slots/dots/buttons stayed at mount counts
    expect(progressRingRenderCount).toBe(6);
    expect(phaseTitleSpy).toHaveBeenCalledTimes(1);
    expect(slotMock.mock.calls.length).toBe(initialSlotCalls);
    expect(buttonRenderCount).toBe(2);
    expect(roundDotsRenderCount).toBe(1);

    act(() => {
      tree?.unmount();
    });
  });
});
