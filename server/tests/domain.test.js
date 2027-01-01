import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { isValidRating } from '../lib/rating.js';
import { isFinishDate, isFullDate } from '../lib/dates.js';
import { ID_FORMAT, toExternalId } from '../lib/ids.js';
import { mapMovie, mapTv, mapGame, toYear } from '../lib/media.js';
import { mapLimit } from '../lib/async.js';
import { encrypt, decrypt } from '../lib/crypto.js';
import { looksLikeAnime } from '../lib/anime.js';
import { byLatest } from '../lib/watches.js';
import { seriesName } from '../lib/collections.js';
import { toRating, newReads } from '../lib/hardcoverSync.js';
import { normalizeName } from '../lib/steam.js';
import { isPerfect, playedGames, localDate } from '../lib/steamSync.js';
import { stripHtml, httpsUrl } from '../lib/googleBooks.js';

test('rating validation enforces 0.5 to 5 in half-star steps', () => {
  for (const ok of [0.5, 1, 2.5, 4, 5]) assert.equal(isValidRating(ok), true);
  for (const bad of [0, -1, 5.5, 3.25, '4', null, NaN]) assert.equal(isValidRating(bad), false);
});

test('finish dates accept year, month, or day formats', () => {
  assert.equal(isFinishDate('2026'), true);
  assert.equal(isFinishDate('2026-04'), true);
  assert.equal(isFinishDate('2026-04-15'), true);
  assert.equal(isFinishDate('2026-13-01'), false);
  assert.equal(isFinishDate('not-a-date'), false);
  assert.equal(isFullDate('2026-04-15'), true);
  assert.equal(isFullDate('2026-04'), false);
});

test('external ID helpers handle TMDB, RAWG, Google Books, and legacy Open Library works', () => {
  assert.equal(ID_FORMAT.movie.test('603'), true);
  assert.equal(ID_FORMAT.book.test('OL45883W'), true);
  assert.equal(ID_FORMAT.book.test('zyTCAlFPjgYC'), true);
  assert.equal(toExternalId('book', 'OL45883W'), '/works/OL45883W');
  assert.equal(toExternalId('book', 'zyTCAlFPjgYC'), 'zyTCAlFPjgYC');
  assert.equal(toExternalId('movie', '603'), '603');
});

test('media mappers normalize TMDB and RAWG objects cleanly', () => {
  assert.equal(toYear('2024-05-01'), 2024);
  assert.equal(toYear(''), null);
  assert.deepEqual(mapMovie({ id: 603, title: 'The Matrix', release_date: '1999-03-31', poster_path: '/p.jpg' }), {
    externalId: '603',
    title: 'The Matrix',
    year: 1999,
    posterUrl: 'https://image.tmdb.org/t/p/w185/p.jpg',
    creator: null,
  });
  assert.deepEqual(mapTv({ id: 1396, name: 'Breaking Bad', first_air_date: '2008-01-20', poster_path: null }), {
    externalId: '1396',
    title: 'Breaking Bad',
    year: 2008,
    posterUrl: null,
    creator: null,
  });
  assert.equal(mapGame({ id: 3498, name: 'GTA V', released: '2013-09-17', background_image: 'https://img' }).year, 2013);
});

test('mapLimit preserves result order and caps concurrency', async () => {
  let active = 0;
  let peak = 0;
  const out = await mapLimit([1, 2, 3, 4, 5, 6], 2, async (n) => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 10));
    active--;
    return n * 10;
  });

  assert.deepEqual(out, [10, 20, 30, 40, 50, 60]);
  assert.ok(peak <= 2);
});

test('AES-256-GCM encrypt/decrypt round-trips and rejects tampered payloads', () => {
  const prev = process.env.TOKEN_ENCRYPTION_KEY;
  process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString('base64');
  try {
    const cipher = encrypt('my-secret-token');
    assert.notEqual(cipher, 'my-secret-token');
    assert.equal(decrypt(cipher), 'my-secret-token');

    const parts = cipher.split('.');
    const tampered = `${parts[0]}.${parts[1]}.${Buffer.from('tampered').toString('base64')}`;
    assert.throws(() => decrypt(tampered));
  } finally {
    if (prev === undefined) delete process.env.TOKEN_ENCRYPTION_KEY;
    else process.env.TOKEN_ENCRYPTION_KEY = prev;
  }
});

test('looksLikeAnime identifies Japanese animation and excludes live action / western animation', () => {
  assert.equal(looksLikeAnime({ genre_ids: [16, 18], origin_country: ['JP'], original_language: 'ja' }), true);
  assert.equal(looksLikeAnime({ genres: [{ id: 16 }], production_countries: [{ iso_3166_1: 'US' }], original_language: 'en' }), false);
  assert.equal(looksLikeAnime({ genre_ids: [18], origin_country: ['JP'], original_language: 'ja' }), false);
});

test('byLatest orders dated logs newest-first before undated logs', () => {
  const logs = [
    { id: 'undated-old', createdAt: new Date('2025-01-01') },
    { id: '2025-03', finishedOn: '2025-03-10', createdAt: new Date('2025-03-10') },
    { id: '2026-01', finishedOn: '2026-01-02', createdAt: new Date('2026-01-02') },
    { id: 'undated-new', createdAt: new Date('2026-02-01') },
  ];
  assert.deepEqual(
    logs.sort(byLatest).map((l) => l.id),
    ['2026-01', '2025-03', 'undated-new', 'undated-old']
  );
});

test('seriesName extracts common game series prefix and ignores bare articles', () => {
  assert.equal(seriesName(['The Witcher', 'The Witcher 2: Assassins of Kings', 'The Witcher 3: Wild Hunt']), 'The Witcher');
  assert.equal(seriesName(['The Last of Us', 'The Elder Scrolls', 'The Sims']), '');
});

test('Hardcover helpers round ratings and deduplicate existing reads', () => {
  assert.equal(toRating(4.25), 4.5);
  assert.equal(toRating(0), undefined);
  assert.equal(toRating(6), 5);

  const incoming = [
    { id: 1, finished_at: '2025-03-02' },
    { id: 2, finished_at: '2026-01-10' },
  ];
  const existing = [{ finishedOn: '2025' }]; // year-only matches 2025-03-02
  assert.deepEqual(
    newReads(incoming, existing).map((r) => r.id),
    [2]
  );
});

test('Steam helpers normalize edition titles, detect 100% games, and sort played games', () => {
  assert.equal(normalizeName('The Witcher® 3: Wild Hunt – Game of the Year Edition'), 'witcher 3 wild hunt');
  assert.equal(isPerfect({ total: 10, unlocks: new Array(10) }), true);
  assert.equal(isPerfect({ total: 0, unlocks: [] }), false);

  const sorted = playedGames([
    { appid: 1, playtime_forever: 0, rtime_last_played: 999 },
    { appid: 2, playtime_forever: 60, rtime_last_played: 100 },
    { appid: 3, playtime_forever: 15, rtime_last_played: 500 },
  ]);
  assert.deepEqual(
    sorted.map((g) => g.appid),
    [3, 2]
  );
  assert.match(localDate(1704067200, 'UTC'), /^2024-01-01$/);
});

test('Google Books helpers strip HTML and upgrade cover URLs to https', () => {
  assert.equal(stripHtml('<p>Hello &amp; <b>world</b></p><br/>Next'), 'Hello & world\n\n\nNext');
  assert.equal(httpsUrl('http://books.google.com/img?id=1&edge=curl'), 'https://books.google.com/img?id=1');
  assert.equal(httpsUrl(null), null);
});
