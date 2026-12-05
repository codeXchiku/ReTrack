import { daysBetween } from '@/core/time';

/**
 * Calculates days remaining until the given exam date.
 * Returns:
 * - null when examDay or todayDay is empty
 * - 0 on the exam day itself
 * - null when the exam day has already passed
 * - positive integer otherwise
 */
export function getDaysLeft(examDay: string, todayDay: string): number | null {
  if (!examDay || !todayDay) {
    return null;
  }
  const diff = daysBetween(todayDay, examDay);
  if (diff < 0) {
    return null;
  }
  return diff;
}

/**
 * Clamps daily goal minutes to the allowed range [15..720] in steps of 15 minutes.
 */
export function clampGoal(min: number): number {
  if (isNaN(min) || min < 15) {
    return 15;
  }
  if (min > 720) {
    return 720;
  }
  const stepped = Math.round(min / 15) * 15;
  return Math.min(720, Math.max(15, stepped));
}

const MONTH_ABBR = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * Formats a 'YYYY-MM-DD' date string into '14 May 2027'.
 */
export function formatExamDateLabel(examDay: string): string {
  const parts = examDay.split('-').map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];
  if (
    !year ||
    !month ||
    !day ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return examDay;
  }
  return `${day} ${MONTH_ABBR[month - 1]} ${year}`;
}

/**
 * Returns true if a non-empty exam date is strictly before `todayDay`.
 */
export function isExamPast(examDay: string, todayDay: string): boolean {
  const trimmed = examDay.trim();
  if (!trimmed || !todayDay) {
    return false;
  }
  return daysBetween(todayDay, trimmed) < 0;
}

/**
 * Formats the Exam row summary for Settings:
 * - No exam -> 'Not set'
 * - Past exam -> '<Name> - Exam passed' or 'Exam passed'
 * - Today -> '<Name> - <Date> (Today)'
 * - Future -> '<Name> - 14 May 2027 (87 days)'
 */
export function formatExamSummary(
  examName: string,
  examDay: string,
  todayDay: string,
): string {
  const trimmedName = examName.trim();
  const trimmedDay = examDay.trim();

  if (!trimmedName && !trimmedDay) {
    return 'Not set';
  }

  if (!trimmedDay) {
    return trimmedName;
  }

  const diff = daysBetween(todayDay, trimmedDay);
  if (diff < 0) {
    return trimmedName ? `${trimmedName} - Exam passed` : 'Exam passed';
  }

  const formattedDate = formatExamDateLabel(trimmedDay);
  const prefix = trimmedName ? `${trimmedName} - ` : '';

  if (diff === 0) {
    return `${prefix}${formattedDate} (Today)`;
  }

  const unit = diff === 1 ? 'day' : 'days';
  return `${prefix}${formattedDate} (${diff} ${unit})`;
}
