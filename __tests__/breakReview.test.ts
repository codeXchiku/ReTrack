import {
  BREAK_REVIEW_LIMIT,
  breakCount,
  formatBreakButtonTitle,
  formatBreakCardTitle,
  formatBreakCountdown,
  getBreakBannerState,
} from '../src/features/cards/logic/breakReview';

describe('breakCount()', () => {
  it('caps combined due + available new cards at 5', () => {
    expect(BREAK_REVIEW_LIMIT).toBe(5);
    expect(breakCount(0, 0)).toBe(0);
    expect(breakCount(1, 0)).toBe(1);
    expect(breakCount(0, 3)).toBe(3);
    expect(breakCount(2, 3)).toBe(5);
    expect(breakCount(5, 0)).toBe(5);
    expect(breakCount(0, 8)).toBe(5);
    expect(breakCount(12, 15)).toBe(5);
  });

  it('guards against negative or non-finite numbers', () => {
    expect(breakCount(-3, -2)).toBe(0);
    expect(breakCount(-2, 4)).toBe(4);
    expect(breakCount(Number.NaN, 2)).toBe(2);
    expect(breakCount(3.9, 1.8)).toBe(4);
  });
});

describe('formatBreakCardTitle / formatBreakButtonTitle / formatBreakCountdown', () => {
  it('handles singular and plural card titles', () => {
    expect(formatBreakCardTitle(1)).toBe('1 card is due');
    expect(formatBreakCardTitle(5)).toBe('5 cards are due');
    expect(formatBreakButtonTitle(1)).toBe('Quick review (1 card)');
    expect(formatBreakButtonTitle(5)).toBe('Quick review (5 cards)');
  });

  it('formats break countdown cleanly without leading zero on minutes', () => {
    expect(formatBreakCountdown(192_000)).toBe('3:12');
    expect(formatBreakCountdown(60_000)).toBe('1:00');
    expect(formatBreakCountdown(45_000)).toBe('0:45');
    expect(formatBreakCountdown(450)).toBe('0:01');
    expect(formatBreakCountdown(0)).toBe('0:00');
    expect(formatBreakCountdown(-5_000)).toBe('0:00');
    expect(formatBreakCountdown(3_665_000)).toBe('1:01:05');
  });
});

describe('getBreakBannerState()', () => {
  it('returns running state during active break or longBreak with time remaining', () => {
    expect(
      getBreakBannerState({
        active: { phase: 'break', status: 'running' },
        remainingMs: 192_000,
      }),
    ).toEqual({
      kind: 'running',
      formattedRemaining: '3:12',
    });

    expect(
      getBreakBannerState({
        active: { phase: 'longBreak', status: 'running' },
        remainingMs: 45_000,
      }),
    ).toEqual({
      kind: 'running',
      formattedRemaining: '0:45',
    });

    expect(
      getBreakBannerState({
        active: { phase: 'break', status: 'paused' },
        remainingMs: 25_000,
      }),
    ).toEqual({
      kind: 'running',
      formattedRemaining: '0:25',
    });
  });

  it('returns over state when break time reaches 0 or timer leaves break phase', () => {
    expect(
      getBreakBannerState({
        active: { phase: 'break', status: 'running' },
        remainingMs: 0,
      }),
    ).toEqual({ kind: 'over' });

    expect(
      getBreakBannerState({
        active: { phase: 'break', status: 'awaitingNext' },
        remainingMs: 0,
      }),
    ).toEqual({ kind: 'over' });

    expect(
      getBreakBannerState({
        active: { phase: 'focus', status: 'running' },
        remainingMs: 15_000,
      }),
    ).toEqual({ kind: 'over' });

    expect(
      getBreakBannerState({
        active: { phase: 'longBreak', status: 'finished' },
        remainingMs: 0,
      }),
    ).toEqual({ kind: 'over' });
  });

  it('returns over state when session has ended (active is null)', () => {
    expect(
      getBreakBannerState({
        active: null,
        remainingMs: null,
      }),
    ).toEqual({ kind: 'over' });
  });
});
