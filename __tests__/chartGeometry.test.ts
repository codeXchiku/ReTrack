import {
  BAR_CHART_HEIGHT,
  buildBarAccessibilityLabel,
  buildWeekBarGeometries,
  buildWeekChartAccessibilityLabel,
  computeBarHeight,
  formatBarTooltip,
  formatExactTooltipDuration,
  formatSplitPercent,
  formatSpokenDuration,
  FUTURE_STUB_HEIGHT,
  getWeekdayName,
  MIN_NON_ZERO_BAR_HEIGHT,
  type WeekBar,
} from '@/features/stats';

const sampleBars: WeekBar[] = [
  { day: '2026-11-30', label: 'M', secs: 2700, isToday: false, isFuture: false },
  { day: '2026-12-01', label: 'T', secs: 3600, isToday: false, isFuture: false },
  { day: '2026-12-02', label: 'W', secs: 1, isToday: false, isFuture: false },
  { day: '2026-12-03', label: 'T', secs: 0, isToday: false, isFuture: false },
  { day: '2026-12-04', label: 'F', secs: 1800, isToday: true, isFuture: false },
  { day: '2026-12-05', label: 'S', secs: 0, isToday: false, isFuture: true },
  { day: '2026-12-06', label: 'S', secs: 5000, isToday: false, isFuture: true },
];

describe('stats chart geometry & label helpers', () => {
  describe('computeBarHeight', () => {
    it('returns thin stub height for future days', () => {
      expect(computeBarHeight(0, 3600, BAR_CHART_HEIGHT, true)).toBe(
        FUTURE_STUB_HEIGHT,
      );
      expect(computeBarHeight(5000, 3600, BAR_CHART_HEIGHT, true)).toBe(
        FUTURE_STUB_HEIGHT,
      );
    });

    it('returns 0 for zero/negative seconds or invalid maxSecs', () => {
      expect(computeBarHeight(0, 3600, BAR_CHART_HEIGHT, false)).toBe(0);
      expect(computeBarHeight(-10, 3600, BAR_CHART_HEIGHT, false)).toBe(0);
      expect(computeBarHeight(600, 0, BAR_CHART_HEIGHT, false)).toBe(0);
      expect(computeBarHeight(600, 3600, 0, false)).toBe(0);
    });

    it('enforces minimum visible height for tiny non-zero durations', () => {
      expect(computeBarHeight(1, 36000, BAR_CHART_HEIGHT, false)).toBe(
        MIN_NON_ZERO_BAR_HEIGHT,
      );
    });

    it('scales proportional heights up to chartHeight', () => {
      expect(computeBarHeight(3600, 3600, BAR_CHART_HEIGHT, false)).toBe(
        BAR_CHART_HEIGHT,
      );
      expect(computeBarHeight(1800, 3600, BAR_CHART_HEIGHT, false)).toBe(60);
    });
  });

  describe('buildWeekBarGeometries', () => {
    it('ignores future days in maxSecs and assigns visual roles', () => {
      const geoms = buildWeekBarGeometries(sampleBars, 120);

      expect(geoms).toHaveLength(7);
      expect(geoms[0]!.maxSecs).toBe(3600);
      expect(geoms[0]!.role).toBe('default');
      expect(geoms[0]!.height).toBe(90); // 2700/3600 * 120
      expect(geoms[1]!.height).toBe(120);
      expect(geoms[2]!.height).toBe(MIN_NON_ZERO_BAR_HEIGHT);
      expect(geoms[3]!.height).toBe(0);
      expect(geoms[4]!.role).toBe('today');
      expect(geoms[4]!.height).toBe(60);
      expect(geoms[5]!.role).toBe('future');
      expect(geoms[5]!.height).toBe(FUTURE_STUB_HEIGHT);
      expect(geoms[6]!.role).toBe('future');
      expect(geoms[6]!.height).toBe(FUTURE_STUB_HEIGHT);
    });
  });

  describe('tooltip and accessibility text builders', () => {
    it('formats exact tooltip duration and weekday', () => {
      expect(formatExactTooltipDuration(0)).toBe('0m');
      expect(formatExactTooltipDuration(45)).toBe('45s');
      expect(formatExactTooltipDuration(75)).toBe('1m 15s');
      expect(formatExactTooltipDuration(25 * 60)).toBe('25m');
      expect(formatExactTooltipDuration(9 * 3600 + 40 * 60)).toBe('9h 40m');
      expect(formatBarTooltip(sampleBars[0]!, 0)).toBe('Monday • 45m');
      expect(formatBarTooltip(sampleBars[2]!, 2)).toBe('Wednesday • 1s');
    });

    it('formats spoken durations with singular/plural units', () => {
      expect(formatSpokenDuration(0)).toBe('0 minutes');
      expect(formatSpokenDuration(1)).toBe('1 second');
      expect(formatSpokenDuration(45)).toBe('45 seconds');
      expect(formatSpokenDuration(60)).toBe('1 minute');
      expect(formatSpokenDuration(2700)).toBe('45 minutes');
      expect(formatSpokenDuration(3660)).toBe('1 hour 1 minute');
      expect(formatSpokenDuration(9 * 3600 + 40 * 60)).toBe(
        '9 hours 40 minutes',
      );
    });

    it('builds summary and per-bar accessibility labels', () => {
      const summary = buildWeekChartAccessibilityLabel(
        sampleBars,
        9 * 3600 + 40 * 60,
      );
      expect(summary).toContain('This week: 9 hours 40 minutes.');
      expect(summary).toContain('Monday 45 minutes, Tuesday 1 hour,');

      expect(buildBarAccessibilityLabel(sampleBars[0]!, 0)).toBe(
        'Monday: 45 minutes',
      );
      expect(buildBarAccessibilityLabel(sampleBars[4]!, 4)).toBe(
        'Friday (today): 30 minutes',
      );
      expect(buildBarAccessibilityLabel(sampleBars[5]!, 5)).toBe(
        'Saturday (upcoming): 0 minutes',
      );
      expect(getWeekdayName(6)).toBe('Sunday');
    });

    it('formats split percentages safely', () => {
      expect(formatSplitPercent(0)).toBe('0%');
      expect(formatSplitPercent(0.296296)).toBe('30%');
      expect(formatSplitPercent(1)).toBe('100%');
      expect(formatSplitPercent(Number.NaN)).toBe('0%');
    });
  });
});
