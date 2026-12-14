import { tmdbGet } from './tmdb.js';
import { toYear, tmdbImage } from './media.js';
import { cached, HOUR } from './cache.js';
import { mapLimit } from './async.js';
import CollectionLink from '../models/CollectionLink.js';

const DAY = 24 * HOUR;

// A movie's collection link is checked again after a month, in case TMDB adds one
const LINK_MAX_AGE = 30 * DAY;

const today = () => new Date().toISOString().slice(0, 10);

async function rawg(path) {
  const url = new URL(`https://api.rawg.io/api${path}`);
  url.searchParams.set('key', process.env.RAWG_KEY);
  url.searchParams.set('page_size', '40');
  const response = await fetch(url);
  if (!response.ok) throw new Error(`RAWG returned ${response.status}`);
  return response.json();
}

// One TMDB collection, with its films in release order
export function movieCollection(id) {
  return cached(
    `collection:movie:${id}`,
    async () => {
      const c = await tmdbGet(`/collection/${id}`);
      const parts = (c.parts ?? [])
        .filter((p) => p.media_type === undefined || p.media_type === 'movie')
        .map((p) => ({
          mediaType: 'movie',
          externalId: String(p.id),
          title: p.title,
          year: toYear(p.release_date),
          posterUrl: tmdbImage(p.poster_path, 'w342'),
          // Announced films are shown, but only released ones count toward the total
          released: Boolean(p.release_date) && p.release_date <= today(),
          date: p.release_date || '9999',
        }))
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(({ date, ...p }) => p);

      return {
        kind: 'movie',
        id: String(c.id),
        name: c.name,
        overview: c.overview || '',
        posterUrl: tmdbImage(c.poster_path, 'w342'),
        backdropUrl: tmdbImage(c.backdrop_path, 'w1280'),
        parts,
      };
    },
    DAY
  );
}

// A game plus the others RAWG lists in its series. RAWG has no name for a series,
// and it includes cancelled and rumoured games, so only released ones are kept.
export function gameSeries(id) {
  return cached(
    `collection:game:${id}`,
    async () => {
      const [game, series] = await Promise.all([rawg(`/games/${id}`), rawg(`/games/${id}/game-series`)]);

      const others = (series.results ?? []).filter((g) => g.released && g.released <= today());
      if (!others.length) return null;

      // The game itself goes in too, even if it hasn't come out yet
      const all = [{ ...game, released: game.released || '9999' }, ...others]
        .sort((a, b) => a.released.localeCompare(b.released));

      return {
        kind: 'game',
        id: String(id),
        name: `${seriesName(all.map((g) => g.name)) || game.name} series`,
        overview: '',
        posterUrl: null,
        backdropUrl: null,
        parts: all.map((g) => ({
          mediaType: 'game',
          externalId: String(g.id),
          title: g.name,
          year: toYear(g.released),
          posterUrl: g.background_image ?? null,
          released: g.released !== '9999',
        })),
      };
    },
    DAY
  );
}

// The words most of the titles start with: "The Witcher 2", "The Witcher 3" -> "The Witcher"
export function seriesName(titles) {
  const words = titles.map((t) => t.replace(/\s*[:\-–].*$/, '').trim().split(/\s+/));
  const needed = Math.max(2, Math.ceil(titles.length / 2));
  let best = '';
  for (let n = 1; n <= 4; n++) {
    const counts = new Map();
    for (const w of words) {
      if (w.length < n) continue;
      const prefix = w.slice(0, n).join(' ');
      counts.set(prefix, (counts.get(prefix) ?? 0) + 1);
    }
    const top = [...counts].sort((a, b) => b[1] - a[1])[0];
    if (!top || top[1] < needed) break;
    best = top[0];
  }
  // A lone "The" or "Super" isn't a name
  return /^(the|a|an|super|new)$/i.test(best) ? '' : best;
}

// Collection ids for these movies, from the database where we can and TMDB otherwise
export async function collectionIdsFor(movieIds) {
  const unique = [...new Set(movieIds)];
  const fresh = new Date(Date.now() - LINK_MAX_AGE);
  const known = await CollectionLink.find({ movieId: { $in: unique }, updatedAt: { $gte: fresh } }).lean();
  const result = new Map(known.map((l) => [l.movieId, l.collectionId]));

  const missing = unique.filter((id) => !result.has(id) && /^\d+$/.test(id));
  await mapLimit(missing, 8, async (movieId) => {
    try {
      const m = await tmdbGet(`/movie/${movieId}`);
      const collectionId = m.belongs_to_collection?.id ?? null;
      result.set(movieId, collectionId);
      await CollectionLink.updateOne(
        { movieId },
        { $set: { collectionId } },
        { upsert: true }
      );
    } catch (err) {
      // A movie TMDB no longer knows about just doesn't count toward anything
      if (err.status === 404) {
        result.set(movieId, null);
        await CollectionLink.updateOne({ movieId }, { $set: { collectionId: null } }, { upsert: true });
      }
    }
  });

  return result;
}

// Remember a link we learned for free while loading a movie's details
export function rememberLink(movieId, collectionId) {
  CollectionLink.updateOne({ movieId }, { $set: { collectionId } }, { upsert: true }).catch(() => {});
}
