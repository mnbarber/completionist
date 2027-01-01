import { isRecapSeason, recapYear } from './recap';

describe('recap date helpers', () => {
  it('shows the home banner in December through January 15 only', () => {
    expect(isRecapSeason(new Date(2026, 10, 30))).toBe(false);
    expect(isRecapSeason(new Date(2026, 11, 1))).toBe(true);
    expect(isRecapSeason(new Date(2027, 0, 15))).toBe(true);
    expect(isRecapSeason(new Date(2027, 0, 16))).toBe(false);
    expect(recapYear(new Date(2027, 0, 15))).toBe(2026);
  });
});
