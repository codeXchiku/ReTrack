import { addDays } from '@/core/time';
import {
  formatStatsDuration,
  getWeekStartDay,
  streakGrid,
  subjectSplit,
  weekBars,
  weekTotalSecs,
  type SubjectMeta,
} from '@/features/stats';

describe('stats aggregate logic', () => {
  describe('weekBars & weekTotalSecs', () => {
    it('builds Monday..Sunday bars when today is Monday', () => {
      const today = '2026-11-09'; // Monday
      const bars = weekBars({ '2026-11-09': 1800, '2026-11-10': 600 }, today);

      expect(bars).toHaveLength(7);
      expect(bars.map(b => b.label)).toEqual([
        'M',
        'T',
        'W',
        'T',
        'F',
        'S',
        'S',
      ]);
      expect(bars[0]).toEqual({
        day: '2026-11-09',
        label: 'M',
        secs: 1800,
        isToday: true,
        isFuture: false,
      });
      for (let i = 1; i < 7; i += 1) {
        expect(bars[i]!.isToday).toBe(false);
        expect(bars[i]!.isFuture).toBe(true);
      }
      expect(bars[6]!.day).toBe('2026-11-15');
    });

    it('builds Monday..Sunday bars when today is Wednesday', () => {
      const today = '2026-11-11'; // Wednesday
      const bars = weekBars(
        {
          '2026-11-09': 600,
          '2026-11-10': 1200,
          '2026-11-11': 900,
          '2026-11-12': 300,
        },
        today,
      );

      expect(bars.map(b => b.day)).toEqual([
        '2026-11-09',
        '2026-11-10',
        '2026-11-11',
        '2026-11-12',
        '2026-11-13',
        '2026-11-14',
        '2026-11-15',
      ]);
      expect(bars[0]!.isToday).toBe(false);
      expect(bars[0]!.isFuture).toBe(false);
      expect(bars[1]!.isFuture).toBe(false);
      expect(bars[2]!.isToday).toBe(true);
      expect(bars[2]!.isFuture).toBe(false);
      expect(bars[3]!.isFuture).toBe(true);
      expect(bars[6]!.isFuture).toBe(true);
      expect(weekTotalSecs(bars)).toBe(3000);
    });

    it('builds Monday..Sunday bars when today is Sunday with zero future days', () => {
      const today = '2026-11-15'; // Sunday
      const bars = weekBars({ '2026-11-15': 2400 }, today);

      expect(bars[0]!.day).toBe('2026-11-09');
      expect(bars[6]).toEqual({
        day: '2026-11-15',
        label: 'S',
        secs: 2400,
        isToday: true,
        isFuture: false,
      });
      expect(bars.every(b => !b.isFuture)).toBe(true);
      expect(weekTotalSecs(bars)).toBe(2400);
    });

    it('handles month and year boundaries accurately', () => {
      // Wednesday Dec 2, 2026 -> week begins Nov 30, 2026
      const monthBoundary = weekBars({ '2026-11-30': 500 }, '2026-12-02');
      expect(monthBoundary[0]!.day).toBe('2026-11-30');
      expect(monthBoundary[6]!.day).toBe('2026-12-06');

      // Thursday Jan 1, 2026 -> week spans Dec 29, 2025 .. Jan 4, 2026
      const yearBoundary = weekBars(
        { '2025-12-29': 1000, '2026-01-01': 2000 },
        '2026-01-01',
      );
      expect(yearBoundary[0]!.day).toBe('2025-12-29');
      expect(yearBoundary[3]!.day).toBe('2026-01-01');
      expect(yearBoundary[3]!.isToday).toBe(true);
      expect(yearBoundary[6]!.day).toBe('2026-01-04');
      expect(weekTotalSecs(yearBoundary)).toBe(3000);
    });

    it('returns 0 for weekTotalSecs on empty input and clamps negatives', () => {
      const bars = weekBars({ '2026-11-09': -50 }, '2026-11-09');
      expect(bars[0]!.secs).toBe(0);
      expect(weekTotalSecs(bars)).toBe(0);
      expect(weekTotalSecs([])).toBe(0);
    });
  });

  describe('subjectSplit', () => {
    const subjectsById: Record<string, SubjectMeta> = {
      s1: { name: 'Maths', color: '#FF0000' },
      s2: { name: 'Physics', color: '#00FF00' },
      s3: { name: 'Chemistry', color: '#0000FF' },
      s4: { name: 'Biology', color: '#FFFF00' },
      s5: { name: 'History', color: '#FF00FF' },
      s6: { name: 'English', color: '#00FFFF' },
    };

    it('returns empty array for empty or all-zero input', () => {
      expect(subjectSplit([], subjectsById)).toEqual([]);
      expect(
        subjectSplit([{ subjectId: 's1', secs: 0 }], subjectsById),
      ).toEqual([]);
    });

    it('returns single segment with fraction 1 for 1 subject', () => {
      const split = subjectSplit(
        [{ subjectId: 's1', secs: 1500 }],
        subjectsById,
      );
      expect(split).toEqual([
        {
          subjectId: 's1',
          name: 'Maths',
          color: '#FF0000',
          secs: 1500,
          fraction: 1,
        },
      ]);
    });

    it('returns all 4 segments without Other when there are 4 subjects', () => {
      const split = subjectSplit(
        [
          { subjectId: 's1', secs: 100 },
          { subjectId: 's2', secs: 400 },
          { subjectId: 's3', secs: 300 },
          { subjectId: 's4', secs: 200 },
        ],
        subjectsById,
        4,
      );

      expect(split).toHaveLength(4);
      expect(split.map(s => s.subjectId)).toEqual(['s2', 's3', 's4', 's1']);
      expect(split.some(s => s.name === 'Other')).toBe(false);
      const sum = split.reduce((acc, s) => acc + s.fraction, 0);
      expect(sum).toBe(1);
      expect(split[0]!.fraction).toBeCloseTo(0.4, 10);
    });

    it('merges subjects beyond maxSegments-1 into Other when 6 subjects exist', () => {
      const split = subjectSplit(
        [
          { subjectId: 's1', secs: 600 },
          { subjectId: 's2', secs: 500 },
          { subjectId: 's3', secs: 400 },
          { subjectId: 's4', secs: 300 },
          { subjectId: 's5', secs: 200 },
          { subjectId: 's6', secs: 100 },
        ],
        subjectsById,
        4,
        '#999999',
      );

      expect(split).toHaveLength(4);
      expect(split.slice(0, 3).map(s => s.name)).toEqual([
        'Maths',
        'Physics',
        'Chemistry',
      ]);
      expect(split[3]).toMatchObject({
        subjectId: null,
        name: 'Other',
        color: '#999999',
        secs: 600,
      });
      const sum = split.reduce((acc, s) => acc + s.fraction, 0);
      expect(sum).toBe(1);
      expect(split[3]!.fraction).toBeCloseTo(600 / 2100, 10);
    });

    it('labels null subjectId as "No subject" with muted color', () => {
      const split = subjectSplit(
        [
          { subjectId: null, secs: 900 },
          { subjectId: 's1', secs: 300 },
        ],
        subjectsById,
        4,
        '#ABCDEF',
      );

      expect(split[0]).toMatchObject({
        subjectId: null,
        name: 'No subject',
        color: '#ABCDEF',
        secs: 900,
      });
      expect(split[1]!.name).toBe('Maths');
      expect(split.reduce((acc, s) => acc + s.fraction, 0)).toBe(1);
    });

    it('breaks equal-seconds ties deterministically and ensures exact fraction sum = 1', () => {
      const split = subjectSplit(
        [
          { subjectId: 's3', secs: 100 },
          { subjectId: 's1', secs: 100 },
          { subjectId: 's2', secs: 100 },
        ],
        subjectsById,
      );

      // Alphabetical tie-break: Chemistry, Maths, Physics
      expect(split.map(s => s.name)).toEqual(['Chemistry', 'Maths', 'Physics']);
      const sum = split.reduce((acc, s) => acc + s.fraction, 0);
      expect(sum).toBe(1);
      expect(split[0]!.fraction).toBeCloseTo(1 / 3, 10);
      expect(split[1]!.fraction).toBeCloseTo(1 / 3, 10);
      expect(split[2]!.fraction).toBeCloseTo(1 / 3, 10);
    });
  });

  describe('streakGrid', () => {
    it('aligns Monday..Sunday across 4 weeks on every weekday (Mon..Sun)', () => {
      // Nov 9, 2026 is Monday -> Nov 15, 2026 is Sunday
      for (let offset = 0; offset < 7; offset += 1) {
        const today = addDays('2026-11-09', offset);
        const grid = streakGrid({}, today, 4);

        expect(grid).toHaveLength(4);
        grid.forEach(row => expect(row).toHaveLength(7));

        // Oldest week first, current week last
        expect(grid[0]![0]!.day).toBe('2026-10-19');
        expect(grid[3]![0]!.day).toBe('2026-11-09');
        expect(grid[3]![6]!.day).toBe('2026-11-15');
        expect(getWeekStartDay(today)).toBe('2026-11-09');

        const lastRow = grid[3]!;
        expect(lastRow[offset]!.isToday).toBe(true);
        expect(lastRow[offset]!.isFuture).toBe(false);

        const futureCells = grid.flat().filter(c => c.isFuture);
        expect(futureCells).toHaveLength(6 - offset);
        const todayCells = grid.flat().filter(c => c.isToday);
        expect(todayCells).toHaveLength(1);
      }
    });

    it('enforces qualification threshold 599 vs 600 and excludes future days', () => {
      const today = '2026-11-11'; // Wednesday
      const grid = streakGrid(
        {
          '2026-11-09': 599,
          '2026-11-10': 600,
          '2026-11-11': 600,
          '2026-11-12': 1200, // future day should not qualify
        },
        today,
        4,
      );

      const lastRow = grid[3]!;
      expect(lastRow[0]!.secs).toBe(599);
      expect(lastRow[0]!.qualified).toBe(false);
      expect(lastRow[1]!.secs).toBe(600);
      expect(lastRow[1]!.qualified).toBe(true);
      expect(lastRow[2]!.qualified).toBe(true);
      expect(lastRow[3]!.isFuture).toBe(true);
      expect(lastRow[3]!.qualified).toBe(false);
    });
  });

  describe('formatStatsDuration', () => {
    it('formats seconds matching expected examples', () => {
      expect(formatStatsDuration(0)).toBe('0m');
      expect(formatStatsDuration(59)).toBe('0m');
      expect(formatStatsDuration(45 * 60)).toBe('45m');
      expect(formatStatsDuration(3600)).toBe('1h');
      expect(formatStatsDuration(9 * 3600 + 40 * 60)).toBe('9h 40m');
      expect(formatStatsDuration(-120)).toBe('0m');
    });
  });
});
