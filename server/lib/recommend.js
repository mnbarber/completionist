import Completion from '../models/Completion.js';
import { tmdbGet } from './tmdb.js';
import { cached, HOUR } from './cache.js';
import { mapGame, mapMovie, mapTv } from './media.js';
import { similarBooks } from './googleBooks.js';
import { isAnimeListing, hentaiOnTmdb } from './anime.js';
import { mapLimit } from './async.js';
import { adultOnAniList } from './anilist.js';

const SEEDS = 6;
// Of the six, this many are always your newest favorites, so logging something shows up straight away.
// The rest rotate each day through everything else you liked.
const NEWEST = 2;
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
  // Each says whether it's anime, so Movies and Shows can leave those to the Anime tab
  movie: async (id) => {
    const m = await tmdbGet(`/movie/${id}?append_to_response=recommendations`);
    return (m.recommendations?.results ?? []).slice(0, 20).map((r) => ({ ...mapMovie(r), anime: isAnimeListing('movie', r) }));
  },
  tv: async (id) => {
    const s = await tmdbGet(`/tv/${id}?append_to_response=recommendations`);
    return (s.recommendations?.results ?? []).slice(0, 20).map((r) => ({ ...mapTv(r), anime: isAnimeListing('tv', r) }));
  },
  game: rawgSuggested,
  book: similarBooks,
};

// Anime is shows and films with the anime flag, so it has no loader of its own
export const RECOMMENDABLE = [...Object.keys(loaders), 'anime'];

// Only ids in the form each source uses. Older Open Library books ("/works/...") can't be used.
const VALID_ID = {
  movie: /^\d+$/,
  tv: /^\d+$/,
  game: /^\d+$/,
  book: /^[A-Za-z0-9_-]{6,20}$/,
};

function similarTo(type, externalId) {
  if (!VALID_ID[type].test(String(externalId))) return null;
  return cached(`rec2:${type}:${externalId}`, () => loaders[type](externalId), REMEMBER);
}

// How much a finished title counts as a hint about your taste
function weight(entry) {
  if (entry.rating == null) return 0.5; // finished but never rated: a mild hint
  if (entry.rating >= 4.5) return 3;
  if (entry.rating >= 4) return 2;
  if (entry.rating >= 3.5) return 1;
  return 0; // you didn't love it, so it doesn't count
}

// A tiny random number generator that gives the same sequence for the same seed,
// so one day's picks stay put all day and change the next
function seededRandom(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pick `count` without repeats, where a bigger weight is more likely to be picked
function weightedPick(items, count, random) {
  return items
    .map((item) => ({ item, key: Math.pow(random(), 1 / item.weight) }))
    .sort((a, b) => b.key - a.key)
    .slice(0, count)
    .map((x) => x.item);
}

const isDay = (day) => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day);

// day: today's date where you are ("2026-12-14"), so the picks turn over at your midnight
export async function recommendFor(uid, type, day) {
  const today = isDay(day) ? day : new Date().toISOString().slice(0, 10);

  // Anime draws on the anime you liked, shows and films both; Movies and Shows on the rest
  const anime = type === 'anime';
  const which = anime
    ? { mediaType: { $in: ['tv', 'movie'] }, anime: true }
    : type === 'tv' || type === 'movie'
      ? { mediaType: type, anime: { $ne: true } }
      : { mediaType: type };
  const fits = (item) => (anime ? item.anime === true : !item.anime);

  const finished = await Completion.find({
    userId: uid,
    ...which,
    status: 'done',
    externalId: { $type: 'string' },
  })
    .sort({ updatedAt: -1 })
    .limit(1000);

  // Everything you liked, newest first
  const liked = finished.map((entry) => ({ entry, weight: weight(entry) })).filter((s) => s.weight > 0);
  if (liked.length === 0) return [];

  // Your newest real favorites (4 stars and up) always count...
  const newest = liked.filter((s) => s.weight >= 2).slice(0, NEWEST);
  // ...and today's draw fills the rest, with higher ratings more likely
  const rest = liked.filter((s) => !newest.includes(s));
  const random = seededRandom(`${uid}:${type}:${today}`);
  const seeds = [...newest, ...weightedPick(rest, SEEDS - newest.length, random)];

  const owned = new Set(
    (await Completion.find({ userId: uid, mediaType: anime ? { $in: ['tv', 'movie'] } : type }).select('mediaType externalId')).map(
      (e) => `${e.mediaType}:${e.externalId}`
    )
  );

  const lists = await Promise.all(
    seeds.map(async (seed) => {
      try {
        const seedType = seed.entry.mediaType;
        const items = (await similarTo(seedType, seed.entry.externalId)) ?? [];
        return { seed, items: items.map((i) => ({ ...i, mediaType: seedType })).filter(fits) };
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
      const key = `${item.mediaType}:${item.externalId}`;
      if (owned.has(key)) return;

      const points = seed.weight * (1 - rank / (items.length + 5));
      const found = scored.get(key) ?? { item, score: 0, best: 0, because: '' };
      found.score += points;
      if (points > found.best) {
        found.best = points;
        found.because = seed.entry.title; // the favorite that points to it most strongly
      }
      scored.set(key, found);
    });
  }

  let ranked = [...scored.values()].sort((a, b) => b.score - a.score).slice(0, 40);
  // TMDB doesn't flag much adult anime as adult, but AniList does
  if (anime) {
    // AniList's adult flag, and TMDB's hentai keyword for what AniList can't be matched to.
    // If either check fails, so does the list (and Try again shows): better than risky picks.
    const adult = await adultOnAniList(ranked.map((s) => s.item));
    ranked = ranked.filter((s) => !adult.has(`${s.item.mediaType}:${s.item.externalId}`));
    const hentai = await mapLimit(ranked, 6, (s) => hentaiOnTmdb(s.item.mediaType, s.item.externalId));
    ranked = ranked.filter((_, i) => !hentai[i]);
  }

  return ranked
    .slice(0, 24)
    .map(({ item: { anime: _, ...item }, because }) => ({ ...item, reason: because }));
}