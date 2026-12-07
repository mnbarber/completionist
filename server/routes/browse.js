import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { tmdbGet } from '../lib/tmdb.js';
import { mapMovie, mapTv, mapBook, mapGame } from '../lib/media.js';

const router = Router();
router.use(requireAuth);

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Upstream returned ${response.status}`);
  return response.json();
}

const isoDate = (d) => d.toISOString().slice(0, 10);

async function rawgGames(params) {
  const url = new URL('https://api.rawg.io/api/games');
  url.searchParams.set('key', process.env.RAWG_KEY);
  url.searchParams.set('page_size', '20');
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const data = await getJson(url);
  return data.results.map(mapGame);
}

async function trendingBooks() {
  const url = new URL('https://openlibrary.org/search.json');
  url.searchParams.set('q', 'trending_z_score:{0 TO *]');
  url.searchParams.set('sort', 'trending');
  url.searchParams.set('limit', '20');
  url.searchParams.set('fields', 'key,title,author_name,first_publish_year,cover_i');
  const data = await getJson(url);
  return data.docs.map(mapBook);
}

const tmdbList = (path, mapper) => async () => {
  const data = await tmdbGet(path);
  return data.results.slice(0, 20).map(mapper);
};

// type -> list id -> a function that fetches that list
const lists = {
  movie: {
    trending: tmdbList('/trending/movie/week', mapMovie),
    top: tmdbList('/movie/top_rated', mapMovie),
    new: tmdbList('/movie/now_playing', mapMovie),
  },
  tv: {
    trending: tmdbList('/trending/tv/week', mapTv),
    top: tmdbList('/tv/top_rated', mapTv),
    new: tmdbList('/tv/on_the_air', mapTv),
  },
  book: {
    trending: trendingBooks,
  },
  game: {
    trending: () => rawgGames({ ordering: '-added' }),
    top: () => rawgGames({ ordering: '-metacritic' }),
    new: () => {
      const now = new Date();
      const start = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
      return rawgGames({ dates: `${isoDate(start)},${isoDate(now)}`, ordering: '-added' });
    },
  },
};

// These lists change slowly, so remember each one for an hour
const cache = new Map();
const TTL = 60 * 60 * 1000;

async function cached(key, loader) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.data;
  const data = await loader();
  cache.set(key, { at: Date.now(), data });
  return data;
}

// GET /api/browse?type=movie&list=trending
router.get('/', async (req, res) => {
  const type = String(req.query.type || '');
  const list = String(req.query.list || 'trending');

  if (!Object.hasOwn(lists, type) || !Object.hasOwn(lists[type], list)) {
    return res.status(400).json({ error: 'Unknown list' });
  }

  try {
    const items = await cached(`${type}:${list}`, lists[type][list]);
    res.json(items.map((item) => ({ ...item, mediaType: type })));
  } catch (err) {
    console.error(`Browse (${type}/${list}) failed:`, err.message);
    res.status(502).json({ error: 'Could not load this list' });
  }
});

export default router;