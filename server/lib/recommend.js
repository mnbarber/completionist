import Completion from '../models/Completion.js';
import { tmdbGet } from './tmdb.js';
import { cached, HOUR } from './cache.js';
import { mapGame, mapMovie, mapTv } from './media.js';
import { similarBooks } from './googleBooks.js';

const SEEDS = 6;
const REMEMBER = 12 * HOUR;

async function rawgSuggested(id) {
  const url = new URL(`https://api.rawg.io/api/games/${id}/suggested`);
  url.searchParams.set('key', process.env.RAWG_KEY);
  url.searchParams.set('page_size', '20');

  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`RAWG returned ${response.status}`);
  const data = await response.json();
  return (data.results ?? []).map(mapGame);
}

// Titles similar to one title, from each source's own idea of "similar"
const loaders = {
  movie: async (id) => {
    const m = await tmdbGet(`/movie/${id}?append_to_response=recommendations`);
    return (m.recommendations?.results ?? []).slice(0, 20).map(mapMovie);
  },
  tv: async (id) => {
    const s = await tmdbGet(`/tv/${id}?append_to_response=recommendations`);
    return (s.recommendations?.results ?? []).slice(0, 20).map(mapTv);
  },
  game: rawgSuggested,
  book: similarBooks,
};

export const RECOMMENDABLE = Object.keys(loaders);

// Only ids in the form each source uses. Older Open Library books ("/works/...") can't be used.
const VALID_ID = {
  movie: /^\d+$/,
  tv: /^\d+$/,
  game: /^\d+$/,
  book: /^[A-Za-z0-9_-]{6,20}$/,
};

function similarTo(type, externalId) {
  if (!VALID_ID[type].test(String(externalId))) return null;
  return cached(`rec:${type}:${externalId}`, () => loaders[type](externalId), REMEMBER);
}

// How much a finished title counts as a hint about your taste
function weight(entry) {
  if (entry.rating == null) return 0.5; // finished but never rated: a mild hint
  if (entry.rating >= 4.5) return 3;
  if (entry.rating >= 4) return 2;
  if (entry.rating >= 3.5) return 1;
  return 0; // you didn't love it, so it doesn't count
}

export async function recommendFor(uid, type) {
  const finished = await Completion.find({
    userId: uid,
    mediaType: type,
    status: 'done',
    externalId: { $type: 'string' },
  })
    .sort({ updatedAt: -1 })
    .limit(80);

  // Best-liked first; among equals, the ones you finished most recently
  const seeds = finished
    .map((entry) => ({ entry, weight: weight(entry) }))
    .filter((s) => s.weight > 0)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, SEEDS);
  if (seeds.length === 0) return [];

  const owned = new Set(
    (await Completion.find({ userId: uid, mediaType: type }).select('externalId')).map(
      (e) => e.externalId
    )
  );

  const lists = await Promise.all(
    seeds.map(async (seed) => {
      try {
        return { seed, items: (await similarTo(type, seed.entry.externalId)) ?? [] };
      } catch (err) {
        console.error(`Recommendations for "${seed.entry.title}" failed:`, err.message);
        return { seed, items: [] };
      }
    })
  );

  // A title scores higher the more of your favorites point to it, and the nearer the top it is
  const scored = new Map();
  for (const { seed, items } of lists) {
    items.forEach((item, rank) => {
      if (owned.has(item.externalId)) return;

      const points = seed.weight * (1 - rank / (items.length + 5));
      const found = scored.get(item.externalId) ?? { item, score: 0, best: 0, because: '' };
      found.score += points;
      if (points > found.best) {
        found.best = points;
        found.because = seed.entry.title; // the favorite that points to it most strongly
      }
      scored.set(item.externalId, found);
    });
  }

  return [...scored.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 24)
    .map((s) => ({ ...s.item, reason: s.because, mediaType: type }));
}