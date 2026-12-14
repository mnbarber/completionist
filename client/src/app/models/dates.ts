// Finish dates can be as exact as someone remembers:
// "2024" (a year), "2024-03" (a month), or "2024-03-05" (a day).
// They still sort correctly as plain strings, and the year is always the first four characters.

export type DatePrecision = 'day' | 'month' | 'year';

export const PARTIAL_DATE = /^\d{4}(-(0[1-9]|1[0-2])(-\d{2})?)?$/;

export function precisionOf(date: string | null | undefined): DatePrecision {
  if (!date || date.length >= 10) return 'day';
  return date.length >= 7 ? 'month' : 'year';
}

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// "Mar 5, 2024", "March 2024", or "2024"
export function formatFinished(date: string | null | undefined): string {
  if (!date) return '';
  const [y, m, d] = date.split('-').map(Number);
  if (!m) return String(y);
  if (!d) return `${MONTH_NAMES[m - 1]} ${y}`;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

// The month number (1-12), or null for a year-only date
export function monthOf(date: string | null | undefined): number | null {
  return date && date.length >= 7 ? Number(date.slice(5, 7)) : null;
}
