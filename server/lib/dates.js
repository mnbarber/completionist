// Finish dates can be as exact as someone remembers:
// "2024" (a year), "2024-03" (a month), or "2024-03-05" (a day).
// They sort correctly as plain strings, and the year is always the first four characters.
const PARTIAL_DATE = /^\d{4}(-(0[1-9]|1[0-2])(-\d{2})?)?$/;

export function isFinishDate(value) {
  return typeof value === 'string' && PARTIAL_DATE.test(value) && !Number.isNaN(Date.parse(value));
}

// Only full dates name a specific day
export const isFullDate = (value) => typeof value === 'string' && value.length === 10;
