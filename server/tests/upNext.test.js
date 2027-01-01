import test from 'node:test';
import assert from 'node:assert/strict';
import { findNextEpisode } from '../lib/upNext.js';

const seasons = [
  {
    seasonNumber: 1,
    episodes: [
      { episodeNumber: 1, name: 'Pilot', airDate: '2025-01-01', runtime: 45, stillUrl: null },
      { episodeNumber: 2, name: 'Second', airDate: '2025-01-08', runtime: 42, stillUrl: null },
    ],
  },
  {
    seasonNumber: 2,
    episodes: [
      { episodeNumber: 1, name: 'Return', airDate: '2026-01-01', runtime: 50, stillUrl: null },
      { episodeNumber: 2, name: 'Future', airDate: '2028-01-01', runtime: 50, stillUrl: null },
    ],
  },
];

test('findNextEpisode returns the first episode when nothing is watched yet', () => {
  const next = findNextEpisode(seasons, new Set(), '2027-01-01');
  assert.equal(next.seasonNumber, 1);
  assert.equal(next.episodeNumber, 1);
  assert.equal(next.seasonWatched, 0);
  assert.equal(next.seasonTotal, 2);
});

test('findNextEpisode advances across season boundaries and skips unaired episodes', () => {
  const next = findNextEpisode(seasons, new Set(['1:1', '1:2']), '2027-01-01');
  assert.equal(next.seasonNumber, 2);
  assert.equal(next.episodeNumber, 1);
  assert.equal(next.seasonTotal, 1);

  const caughtUp = findNextEpisode(seasons, new Set(['1:1', '1:2', '2:1']), '2027-01-01');
  assert.equal(caughtUp, null);
});

test('findNextEpisode falls back to an earlier missed episode when caught up at the end', () => {
  const next = findNextEpisode(seasons, new Set(['1:1', '2:1']), '2027-01-01');
  assert.equal(next.seasonNumber, 1);
  assert.equal(next.episodeNumber, 2);
});
