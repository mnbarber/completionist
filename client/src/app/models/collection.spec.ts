import { progressOf } from './collection';
import { Status } from './completion';

describe('progressOf', () => {
  const parts = [
    { mediaType: 'movie' as const, externalId: '1', released: true },
    { mediaType: 'movie' as const, externalId: '2', released: true },
    { mediaType: 'movie' as const, externalId: '3', released: true },
    { mediaType: 'movie' as const, externalId: '4', released: false },
  ];
  const statuses = (map: Record<string, Status>) => (_t: string, id: string) => map[id] ?? null;

  it('counts finished released parts', () => {
    expect(progressOf(parts, statuses({ '1': 'done', '2': 'want' }))).toEqual({
      done: 1,
      total: 3,
      percent: 33,
      complete: false,
    });
  });

  it('is complete when every released part is done', () => {
    const p = progressOf(parts, statuses({ '1': 'done', '2': 'done', '3': 'done' }));
    expect(p.complete).toBe(true);
    expect(p.percent).toBe(100);
  });

  it('counts an unreleased part you somehow finished', () => {
    expect(progressOf(parts, statuses({ '4': 'done' })).total).toBe(4);
  });

  it('handles nothing at all', () => {
    expect(progressOf([], statuses({}))).toEqual({ done: 0, total: 0, percent: 0, complete: false });
  });
});
