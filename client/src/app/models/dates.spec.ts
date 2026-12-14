import { formatFinished, monthOf, precisionOf } from './dates';

describe('finish dates', () => {
  it('shows each kind of date the way it was given', () => {
    expect(formatFinished('2024')).toBe('2024');
    expect(formatFinished('2024-03')).toBe('March 2024');
    expect(formatFinished('2024-03-05')).toContain('2024');
    expect(formatFinished(undefined)).toBe('');
  });

  it('knows how exact a date is', () => {
    expect(precisionOf('2024')).toBe('year');
    expect(precisionOf('2024-03')).toBe('month');
    expect(precisionOf('2024-03-05')).toBe('day');
  });

  it('has no month for a year-only date', () => {
    expect(monthOf('2024')).toBeNull();
    expect(monthOf('2024-11')).toBe(11);
  });
});
