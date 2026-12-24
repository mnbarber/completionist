import { Router } from 'express';
import { authUnless, readsArePublic } from '../middleware/auth.js';
import { tmdbGet } from '../lib/tmdb.js';
import { mapMovie, mapTv, mapGame } from '../lib/media.js';
import { isAnimeListing } from '../lib/anime.js';
import { animeLists, seasonChart, currentSeason, SEASONS } from '../lib/anilist.js';
import { cached, HOUR } from '../lib/cache.js';
import { popularBooks, bookByTitle } from '../lib/googleBooks.js';
import { hardcoverBooks } from '../lib/hardcover.js';

const router = Router();
router.use(authUnless(readsArePublic));

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Upstream returned ${response.status}`);
  return response.json();
}

const isoDate = (d) => d.toISOString().slice(0, 10);
const subjects = (...names) => names.map((name) => `subject:"${name}"`);

// Apple supplies the ranking; Google Books supplies the covers and ids our app uses
async function appleBestsellers() {
  const data = await getJson(
    'https://rss.marketingtools.apple.com/api/v2/us/books/top-paid/25/books.json'
  );
  const entries = data.feed.results;

  const found = await Promise.all(
    entries.map((e) => bookByTitle(e.name, e.artistName).catch(() => null))
  );

  // Two chart entries can map to the same Google volume, so keep each one once
  const seen = new Set();
  const books = [];
  for (const book of found) {
    if (book && !seen.has(book.externalId)) {
      seen.add(book.externalId);
      books.push(book);
    }
  }

  // If most lookups failed, don't cache a nearly empty list
  if (books.length < entries.length / 2) throw new Error('Too few chart matches in Google Books');
  return books;
}

async function rawgGames(params) {
  const url = new URL('https://api.rawg.io/api/games');
  url.searchParams.set('key', process.env.RAWG_KEY);
  url.searchParams.set('page_size', '20');
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const data = await getJson(url);
  return data.results.map(mapGame);
}

// Anime has its own tab, so it's left out of the regular movie and show lists
const tmdbList = (path, mapper, type) => async () => {
  const data = await tmdbGet(path);
  return data.results.filter((r) => !isAnimeListing(type, r)).slice(0, 20).map(mapper);
};

// type -> list id -> a function that fetches that list
const lists = {
  movie: {
    trending: tmdbList('/trending/movie/week', mapMovie, 'movie'),
    top: tmdbList('/movie/top_rated', mapMovie, 'movie'),
    new: tmdbList('/movie/now_playing', mapMovie, 'movie'),
  },
  tv: {
    trending: tmdbList('/trending/tv/week', mapTv, 'tv'),
    top: tmdbList('/tv/top_rated', mapTv, 'tv'),
    new: tmdbList('/tv/on_the_air', mapTv, 'tv'),
  },
  // From AniList: see lib/anilist.js
  anime: animeLists,
  book: {
    'hc-week': () => hardcoverBooks({ duration: 'week' }),
    'hc-month': () => hardcoverBooks({ duration: 'month' }),
    'hc-year': () => hardcoverBooks({ duration: 'one_year' }),
    'hc-all': () => hardcoverBooks({ duration: 'all' }),
    'hc-fiction': () => hardcoverBooks({ duration: 'month', kind: 1 }),
    'hc-nonfiction': () => hardcoverBooks({ duration: 'month', kind: 2 }),
    bestsellers: appleBestsellers,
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

// GET /api/browse/anime-season?season=WINTER&year=2027 (both optional: this season)
router.get('/anime-season', async (req, res) => {
  const now = currentSeason();
  const season = String(req.query.season || now.season).toUpperCase();
  const year = Number(req.query.year || now.year);
  if (!SEASONS.includes(season) || !Number.isInteger(year) || year < 1940 || year > now.year + 2) {
    return res.status(400).json({ error: 'Unknown season' });
  }

  try {
    const items = await cached(`anime:season:${season}:${year}`, () => seasonChart(season, year), HOUR);
    res.json({ season, year, items });
  } catch (err) {
    console.error(`Anime season (${season} ${year}) failed:`, err.message);
    res.status(502).json({ error: 'Could not load this season' });
  }
});

// GET /api/browse?type=movie&list=trending
router.get('/', async (req, res) => {
  const type = String(req.query.type || '');
  const list = String(req.query.list || 'trending');

  if (!Object.hasOwn(lists, type) || !Object.hasOwn(lists[type], list)) {
    return res.status(400).json({ error: 'Unknown list' });
  }

  try {
    const ttl = type === 'book' ? 12 * HOUR : HOUR;
    const items = await cached(`${type}:${list}`, lists[type][list], ttl);
    // Anime lists hold both shows and films, so those items say which they are
    res.json(items.map((item) => ({ ...item, mediaType: item.mediaType ?? type })));
  } catch (err) {
    console.error(`Browse (${type}/${list}) failed:`, err.message);
    res.status(502).json({ error: 'Could not load this list' });
  }
});

export default router;