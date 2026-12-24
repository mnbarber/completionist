import { Router } from 'express';
import { authUnless, readsArePublic } from '../middleware/auth.js';
import { mapMovie, mapTv, mapGame } from '../lib/media.js';
import { searchBooks } from '../lib/googleBooks.js';
import { isAnimeListing } from '../lib/anime.js';

const router = Router();
router.use(authUnless(readsArePublic));

const tmdbHeaders = () => ({
  Authorization: `Bearer ${process.env.TMDB_TOKEN}`,
  accept: 'application/json',
});

async function getJson(url, headers = {}) {
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`Upstream returned ${response.status}`);
  return response.json();
}

const providers = {
  async movie(q) {
    const url = new URL('https://api.themoviedb.org/3/search/movie');
    url.searchParams.set('query', q);
    url.searchParams.set('include_adult', 'false');
    const data = await getJson(url, tmdbHeaders());
    return data.results.slice(0, 10).map(mapMovie);
  },

  async tv(q) {
    const url = new URL('https://api.themoviedb.org/3/search/tv');
    url.searchParams.set('query', q);
    url.searchParams.set('include_adult', 'false');
    const data = await getJson(url, tmdbHeaders());
    return data.results.slice(0, 10).map(mapTv);
  },

  // Anime shows and films together, shows first, as TMDB ranks them
  async anime(q) {
    const search = async (kind, map) => {
      const url = new URL(`https://api.themoviedb.org/3/search/${kind}`);
      url.searchParams.set('query', q);
      url.searchParams.set('include_adult', 'false');
      const data = await getJson(url, tmdbHeaders());
      return data.results.filter((r) => isAnimeListing(kind, r)).map((r) => ({ ...map(r), mediaType: kind }));
    };
    const [shows, films] = await Promise.all([search('tv', mapTv), search('movie', mapMovie)]);
    return [...shows.slice(0, 8), ...films.slice(0, 5)];
  },

  async book(q) {
    return searchBooks(q);
  },

  async game(q) {
    const url = new URL('https://api.rawg.io/api/games');
    url.searchParams.set('key', process.env.RAWG_KEY);
    url.searchParams.set('search', q);
    url.searchParams.set('page_size', '10');
    const data = await getJson(url);
    return data.results.map(mapGame);
  },
};

// GET /api/search?type=book&q=dune
router.get('/', async (req, res) => {
  const type = String(req.query.type || '');
  const q = String(req.query.q || '').trim();

  if (!Object.hasOwn(providers, type)) {
    return res.status(400).json({ error: 'Unknown media type' });
  }
  if (!q) return res.json([]);

  try {
    const results = await providers[type](q);
    res.json(results.map((r) => ({ ...r, mediaType: r.mediaType ?? type })));
  } catch (err) {
    console.error(`Search (${type}) failed:`, err.message);
    res.status(502).json({ error: 'Search failed' });
  }
});

export default router;