import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import {
  StatTile,
  StreakGrid,
  SubjectSplitBar,
  WeekBarChart,
  type StatsData,
  type WeekBar,
} from '@/features/stats';
import { StatsScreen, SKELETON_DELAY_MS } from '../src/features/stats/screens/StatsScreen';

const mockNavigateTo = jest.fn();

jest.mock('@/core/navigation', () => ({
  navigateTo: (...args: unknown[]) => mockNavigateTo(...args),
}));

jest.mock('@/core/theme', () => {
  const actual = jest.requireActual('@/core/theme');
  return {
    ...actual,
    useTheme: () => ({
      tokens: {
        colors: actual.darkPalette,
        spacing: actual.spacing,
        radii: actual.radii,
        typography: actual.typography,
        subjects: actual.subjectColors,
      },
      isDark: true,
      mode: 'dark',
      setMode: jest.fn(),
    }),
  };
});

const mockUseStats = jest.fn<StatsData, []>();
jest.mock('../src/features/stats/hooks/useStats', () => ({
  useStats: () => mockUseStats(),
}));

const sampleWeekBars: WeekBar[] = [
  { day: '2026-11-30', label: 'M', secs: 2700, isToday: false, isFuture: false },
  { day: '2026-12-01', label: 'T', secs: 1500, isToday: false, isFuture: false },
  { day: '2026-12-02', label: 'W', secs: 300, isToday: false, isFuture: false },
  { day: '2026-12-03', label: 'T', secs: 1200, isToday: false, isFuture: false },
  { day: '2026-12-04', label: 'F', secs: 2400, isToday: false, isFuture: false },
  { day: '2026-12-05', label: 'S', secs: 1800, isToday: true, isFuture: false },
  { day: '2026-12-06', label: 'S', secs: 0, isToday: false, isFuture: true },
];

const readyStats: StatsData = {
  status: 'ready',
  weekBars: sampleWeekBars,
  weekTotalSecs: 9900, // 2h 45m
  split: [
    {
      subjectId: 's1',
      name: 'Physics',
      color: '#3B82F6',
      secs: 5400,
      fraction: 0.5454,
    },
    {
      subjectId: null,
      name: 'Other',
      color: '#8C90B5',
      secs: 4500,
      fraction: 0.4546,
    },
  ],
  grid: [
    sampleWeekBars.map(b => ({
      day: b.day,
      secs: b.secs,
      qualified: b.secs >= 600 && !b.isFuture,
      isToday: b.isToday,
      isFuture: b.isFuture,
    })),
  ],
  tiles: {
    cardsMastered: 12,
    bestStreak: 9,
    currentStreak: 3,
    totalFocusedSecs: 34800, // 9h 40m
    totalSessions: 20,
  },
};

function findAllText(root: ReactTestRenderer.ReactTestInstance): string[] {
  return root
    .findAllByType('Text' as unknown as React.ComponentType)
    .map(node => node.props.children)
    .flat()
    .map(v => String(v));
}

describe('stats UI components & StatsScreen', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockNavigateTo.mockClear();
    mockUseStats.mockReturnValue(readyStats);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('WeekBarChart exposes summary label, bar labels, and tap-to-toggle/auto-hide tooltip', async () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = ReactTestRenderer.create(
        <WeekBarChart bars={sampleWeekBars} weekTotalSecs={9900} />,
      );
    });

    const summaryNodes = renderer.root.findAll(
      n =>
        typeof n.props.accessibilityLabel === 'string' &&
        n.props.accessibilityLabel.startsWith('This week: 2 hours 45 minutes.'),
    );
    expect(summaryNodes.length).toBeGreaterThan(0);

    const mondayBtn = renderer.root.findByProps({
      accessibilityLabel: 'Monday: 45 minutes',
    });

    // Tap Monday -> tooltip shows
    await act(async () => {
      mondayBtn.props.onPress();
    });
    expect(
      renderer.root.findAllByProps({ accessibilityLabel: 'Monday • 45m' })
        .length,
    ).toBeGreaterThan(0);

    // Tap Monday again -> tooltip disappears
    await act(async () => {
      mondayBtn.props.onPress();
    });
    expect(
      renderer.root.findAllByProps({ accessibilityLabel: 'Monday • 45m' }),
    ).toHaveLength(0);

    // Tap Saturday (today) -> auto-disappears after 4000ms
    const satBtn = renderer.root.findByProps({
      accessibilityLabel: 'Saturday (today): 30 minutes',
    });
    await act(async () => {
      satBtn.props.onPress();
    });
    expect(
      renderer.root.findAllByProps({ accessibilityLabel: 'Saturday • 30m' })
        .length,
    ).toBeGreaterThan(0);

    await act(async () => {
      jest.advanceTimersByTime(4000);
    });
    expect(
      renderer.root.findAllByProps({ accessibilityLabel: 'Saturday • 30m' }),
    ).toHaveLength(0);

    await act(async () => {
      renderer.unmount();
    });
  });

  it('SubjectSplitBar renders legend items and empty fallback', async () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = ReactTestRenderer.create(
        <SubjectSplitBar segments={readyStats.split} />,
      );
    });

    const textJoined = findAllText(renderer.root).join(' | ');
    expect(textJoined).toContain('Physics');
    expect(textJoined).toContain('1h 30m');
    expect(textJoined).toContain('55%');
    expect(textJoined).toContain('Other');

    await act(async () => {
      renderer.update(<SubjectSplitBar segments={[]} />);
    });
    expect(findAllText(renderer.root).join(' ')).toContain(
      'No study sessions recorded this week yet.',
    );

    await act(async () => {
      renderer.unmount();
    });
  });

  it('StreakGrid and StatTile render expected cells and labels', async () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = ReactTestRenderer.create(
        <>
          <StreakGrid grid={readyStats.grid} />
          <StatTile label="Cards mastered" value="12" />
        </>,
      );
    });

    const allText = findAllText(renderer.root).join(' | ');
    expect(allText).toContain('A day counts after 10 minutes of focus.');
    expect(allText).toContain('12');
    expect(allText).toContain('Cards mastered');

    await act(async () => {
      renderer.unmount();
    });
  });

  it('StatsScreen avoids loading flash under 200ms and shows skeleton at 200ms', async () => {
    mockUseStats.mockReturnValue({ ...readyStats, status: 'loading' });

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = ReactTestRenderer.create(<StatsScreen />);
    });

    expect(
      renderer.root.findAllByProps({ accessibilityLabel: 'Loading stats' }),
    ).toHaveLength(0);

    await act(async () => {
      jest.advanceTimersByTime(SKELETON_DELAY_MS - 1);
    });
    expect(
      renderer.root.findAllByProps({ accessibilityLabel: 'Loading stats' }),
    ).toHaveLength(0);

    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(
      renderer.root.findAllByProps({ accessibilityLabel: 'Loading stats' })
        .length,
    ).toBeGreaterThan(0);

    await act(async () => {
      renderer.unmount();
    });
  });

  it('StatsScreen empty state navigates to focus tab and ready state displays all sections', async () => {
    mockUseStats.mockReturnValue({ ...readyStats, status: 'empty' });

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = ReactTestRenderer.create(<StatsScreen />);
    });

    expect(findAllText(renderer.root).join(' ')).toContain(
      'Your progress will appear here',
    );
    const startBtn = renderer.root.findByProps({
      accessibilityLabel: 'Start a focus session',
    });
    await act(async () => {
      startBtn.props.onPress();
    });
    expect(mockNavigateTo).toHaveBeenCalledWith('focus');

    mockUseStats.mockReturnValue(readyStats);
    await act(async () => {
      renderer.update(<StatsScreen />);
    });

    const joined = findAllText(renderer.root).join(' | ');
    expect(joined).toContain('THIS WEEK');
    expect(joined).toContain('2h 45m');
    expect(joined).toContain('BY SUBJECT');
    expect(joined).toContain('STREAK (last 4 weeks)');
    expect(joined).toContain('Cards mastered');
    expect(joined).toContain('Best streak (days)');
    expect(joined).toContain('Current streak');
    expect(joined).toContain('Total focus time');
    expect(joined).toContain('9h 40m');

    await act(async () => {
      renderer.unmount();
    });
  });
});
