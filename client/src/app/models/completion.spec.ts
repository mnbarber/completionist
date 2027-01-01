import { onTab, resumeStatus, statusesFor, statusLabel, detailLink } from './completion';

describe('completion model helpers', () => {
  it('routes anime shows and films to the anime tab and keeps non-anime on their media tabs', () => {
    expect(onTab({ mediaType: 'tv', anime: true }, 'anime')).toBe(true);
    expect(onTab({ mediaType: 'tv', anime: true }, 'tv')).toBe(false);
    expect(onTab({ mediaType: 'movie', anime: true }, 'anime')).toBe(true);
    expect(onTab({ mediaType: 'movie', anime: false }, 'movie')).toBe(true);
    expect(onTab({ mediaType: 'book', anime: true }, 'anime')).toBe(false);
  });

  it('handles movie vs non-movie statuses and resume targets', () => {
    expect(statusesFor('movie')).toEqual(['want', 'done', 'dropped']);
    expect(statusesFor('tv')).toEqual(['current', 'want', 'done', 'dropped']);
    expect(resumeStatus('movie')).toBe('want');
    expect(resumeStatus('game')).toBe('current');
    expect(statusLabel('book', 'current')).toBe('Currently reading');
    expect(statusLabel('game', 'dropped')).toBe('Dropped');
  });

  it('strips /works/ prefix when building Open Library detail links', () => {
    expect(detailLink('book', '/works/OL45883W')).toEqual(['/details', 'book', 'OL45883W']);
    expect(detailLink('movie', '603')).toEqual(['/details', 'movie', '603']);
  });
});
