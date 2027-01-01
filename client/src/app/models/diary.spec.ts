import { buildDiaryEntries, diaryDay, diaryYears, groupDiary } from './diary';
import { Completion } from './completion';
import { Watch } from './watch';

const completions: Completion[] = [
  { id: 'c1', mediaType: 'movie', status: 'done', title: 'Dune', year: 2021 },
  { id: 'c2', mediaType: 'book', status: 'done', title: 'Piranesi', year: 2020 },
];

const watches: Watch[] = [
  {
    id: 'w1',
    completionId: 'c1',
    mediaType: 'movie',
    rating: 4.5,
    finishedOn: '2026-12-14',
    rewatch: false,
    review: '',
    spoiler: false,
    likeCount: 0,
    createdAt: '2026-12-14T10:00:00Z',
  },
  {
    id: 'w2',
    completionId: 'c2',
    mediaType: 'book',
    rating: 5,
    finishedOn: '2026',
    rewatch: false,
    review: '',
    spoiler: false,
    likeCount: 0,
    createdAt: '2026-05-01T10:00:00Z',
  },
  {
    id: 'w3',
    completionId: 'c1',
    mediaType: 'movie',
    rating: 5,
    rewatch: true,
    review: '',
    spoiler: false,
    likeCount: 0,
    createdAt: '2025-01-01T10:00:00Z',
  },
];

describe('diary helpers', () => {
  it('groups dated, year-only, and undated watches in newest-first order', () => {
    const entries = buildDiaryEntries(watches, completions);
    const groups = groupDiary(entries);

    expect(groups.map((g) => g.label)).toEqual(['December 2026', '2026 (no month)', 'Undated']);
    expect(diaryYears(entries)).toEqual([2026]);
    expect(diaryDay('2026-12-04')).toBe('4');
    expect(diaryDay('2026-12')).toBe('—');
  });
});
