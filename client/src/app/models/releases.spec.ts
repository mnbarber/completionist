import {
  buildCalendarMonth,
  countdownLabel,
  fullReleaseDate,
  monthLabel,
  nextReleaseMonth,
  reasonLabel,
  UpcomingRelease,
} from './releases';

const sample: UpcomingRelease[] = [
  {
    key: 'season:1:2:out',
    kind: 'season',
    phase: 'out',
    reason: 'library',
    mediaType: 'tv',
    externalId: '1',
    title: 'Severance',
    detail: 'Season 2',
    posterUrl: null,
    releaseOn: '2027-01-10',
  },
  {
    key: 'movie:10:upcoming',
    kind: 'movie',
    phase: 'upcoming',
    reason: 'library',
    mediaType: 'movie',
    externalId: '10',
    title: 'Dune: Messiah',
    detail: '',
    posterUrl: null,
    releaseOn: '2027-03-15',
  },
  {
    key: 'game:5:upcoming',
    kind: 'game',
    phase: 'upcoming',
    reason: 'series',
    mediaType: 'game',
    externalId: '5',
    title: 'Next RPG',
    detail: 'RPG',
    posterUrl: null,
    releaseOn: null,
  },
];

describe('releases calendar helpers', () => {
  it('builds a full 7-column month grid with releases placed on matching days', () => {
    const cells = buildCalendarMonth(2027, 0, sample, '2027-01-01');
    expect(cells.length % 7).toBe(0);
    expect(monthLabel(2027, 0)).toBe('January 2027');

    const jan1 = cells.find((c) => c.iso === '2027-01-01');
    const jan10 = cells.find((c) => c.iso === '2027-01-10');
    expect(jan1?.isToday).toBe(true);
    expect(jan10?.items.map((i) => i.title)).toEqual(['Severance']);
  });

  it('finds the next month with a release and formats dates and reasons', () => {
    expect(nextReleaseMonth(sample, '2027-02-01')).toEqual({
      year: 2027,
      month: 2,
      label: 'March 2027',
    });
    expect(fullReleaseDate('2027-03-15')).toBe('March 15, 2027');
    expect(fullReleaseDate(null)).toBe('Release date TBA');
    expect(countdownLabel('2027-01-01', '2027-01-01')).toBe('Today');
    expect(countdownLabel('2027-01-02', '2027-01-01')).toBe('Tomorrow');
    expect(countdownLabel('2027-01-06', '2027-01-01')).toBe('In 5 days');
    expect(countdownLabel('2026-12-30', '2027-01-01')).toBe('2 days ago');
    expect(reasonLabel(sample[0])).toBe('New season');
    expect(reasonLabel(sample[2])).toBe('Series you play');
  });
});
