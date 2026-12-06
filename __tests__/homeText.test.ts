import type { TimerConfig } from '@/features/focus';
import {
  cardsDueTileText,
  examChipText,
  formatGoalDuration,
  goalProgress,
  greetingFor,
  startButtonLabels,
  streakTileText,
} from '../src/features/home/logic/homeText';

describe('homeText pure helpers', () => {
  describe('greetingFor', () => {
    it('returns morning, afternoon, and evening across local hours', () => {
      expect(greetingFor(0)).toBe('Good morning');
      expect(greetingFor(11)).toBe('Good morning');
      expect(greetingFor(12)).toBe('Good afternoon');
      expect(greetingFor(16)).toBe('Good afternoon');
      expect(greetingFor(17)).toBe('Good evening');
      expect(greetingFor(23)).toBe('Good evening');
    });

    it('handles negative, wrapping, and non-finite hours safely', () => {
      expect(greetingFor(24)).toBe('Good morning');
      expect(greetingFor(-1)).toBe('Good evening');
      expect(greetingFor(Number.NaN)).toBe('Good afternoon');
    });
  });

  describe('examChipText', () => {
    it('formats 0, 1, 87 days and null/negative safely', () => {
      expect(examChipText(null)).toBeNull();
      expect(examChipText(-2)).toBeNull();
      expect(examChipText(0)).toBe('TODAY!');
      expect(examChipText(1)).toBe('EXAM IN 1 DAY');
      expect(examChipText(87)).toBe('EXAM IN 87 DAYS');
    });
  });

  describe('goalProgress', () => {
    it('computes 0%, 50%, 100%, and >100% progress accurately', () => {
      expect(goalProgress(0, 120)).toEqual({
        progress: 0,
        percent: 0,
        reached: false,
        todayText: '0m',
        targetText: 'of 2h target',
      });

      expect(goalProgress(60 * 60, 120)).toEqual({
        progress: 0.5,
        percent: 50,
        reached: false,
        todayText: '1h',
        targetText: 'of 2h target',
      });

      expect(goalProgress(120 * 60, 120)).toEqual({
        progress: 1,
        percent: 100,
        reached: true,
        todayText: '2h',
        targetText: 'of 2h target',
      });

      expect(goalProgress(150 * 60, 120)).toEqual({
        progress: 1,
        percent: 100,
        reached: true,
        todayText: '2h 30m',
        targetText: 'of 2h target',
      });
    });

    it('does not show 100% or reached just short of goal', () => {
      const almost = goalProgress(119 * 60 + 50, 120);
      expect(almost.reached).toBe(false);
      expect(almost.percent).toBe(99);
      expect(almost.todayText).toBe('1h 59m');
    });

    it('formats non-hour targets and guards invalid inputs', () => {
      expect(goalProgress(78 * 60, 120).todayText).toBe('1h 18m');
      expect(goalProgress(-10, 45)).toEqual({
        progress: 0,
        percent: 0,
        reached: false,
        todayText: '0m',
        targetText: 'of 45m target',
      });
      expect(formatGoalDuration(0)).toBe('0m');
    });
  });

  describe('startButtonLabels', () => {
    const basePomodoro: TimerConfig = {
      mode: 'pomodoro',
      subjectId: 'sub-1',
      focusMs: 50 * 60 * 1000,
      breakMs: 10 * 60 * 1000,
      longBreakMs: 30 * 60 * 1000,
      rounds: 4,
      silence: true,
      keepAwake: true,
    };

    const countdownConfig: TimerConfig = {
      mode: 'countdown',
      subjectId: null,
      focusMs: 30 * 60 * 1000,
      breakMs: 0,
      longBreakMs: 0,
      rounds: 1,
      silence: false,
      keepAwake: true,
    };

    const stopwatchConfig: TimerConfig = {
      mode: 'stopwatch',
      subjectId: 'sub-2',
      focusMs: 0,
      breakMs: 0,
      longBreakMs: 0,
      rounds: 1,
      silence: false,
      keepAwake: false,
    };

    it('defaults to Pomodoro 25:00 and No subject when config and subject are null', () => {
      expect(startButtonLabels(null, null)).toEqual({
        title: 'START FOCUS 25:00',
        subtitle: 'No subject | Pomodoro',
        subTab: 'pomodoro',
      });
    });

    it('uses provided subject name even when config is null', () => {
      expect(startButtonLabels(null, 'Physics')).toEqual({
        title: 'START FOCUS 25:00',
        subtitle: 'Physics | Pomodoro',
        subTab: 'pomodoro',
      });
    });

    it('formats pomodoro, countdown, and stopwatch configs', () => {
      expect(startButtonLabels(basePomodoro, 'Chemistry')).toEqual({
        title: 'START FOCUS 50:00',
        subtitle: 'Chemistry | Pomodoro',
        subTab: 'pomodoro',
      });

      expect(startButtonLabels(countdownConfig, null)).toEqual({
        title: 'START FOCUS 30:00',
        subtitle: 'No subject | Simple',
        subTab: 'simple',
      });

      expect(startButtonLabels(stopwatchConfig, 'Maths')).toEqual({
        title: 'START FOCUS',
        subtitle: 'Maths | Simple',
        subTab: 'simple',
      });
    });
  });

  describe('streakTileText & cardsDueTileText', () => {
    it('formats streak title and keep-it caption properly', () => {
      expect(streakTileText({ current: 0, todayQualified: false })).toEqual({
        title: '0 day streak',
        caption: null,
      });
      expect(streakTileText({ current: 7, todayQualified: false })).toEqual({
        title: '7 day streak',
        caption: 'Study 10 min to keep it',
      });
      expect(streakTileText({ current: 7, todayQualified: true })).toEqual({
        title: '7 day streak',
        caption: null,
      });
    });

    it('formats cards due tile text cleanly', () => {
      expect(cardsDueTileText(0)).toBe('All clear');
      expect(cardsDueTileText(1)).toBe('1 card due');
      expect(cardsDueTileText(12)).toBe('12 cards due');
    });
  });
});
