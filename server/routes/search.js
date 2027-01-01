import { Router } from 'express';
import { authUnless, readsArePublic } from '../middleware/auth.js';
import { mapMovie, mapTv, mapGame } from '../lib/media.js';
import { searchBooks } from '../lib/googleBooks.js';
import { isAnimeListing } from '../lib/anime.js';
import { tmdbGet } from '../lib/tmdb.js';
import { rawgGet } from '../lib/rawg.js';

const router = Router();
router.use(authUnless(readsArePublic));

function tmdbSearch(kind, q) {
  const params = new URLSearchParams({ query: q, include_adult: 'false' });
  return tmdbGet(`/search/${kind}?${params}`);
}

const providers = {
  async movie(q) {
    const data = await tmdbSearch('movie', q);
    return data.results.slice(0, 10).map(mapMovie);
  },

  async tv(q) {
    const data = await tmdbSearch('tv', q);
    return data.results.slice(0, 10).map(mapTv);
  },

  // Anime shows and films together, shows first, as TMDB ranks them
  async anime(q) {
    const search = async (kind, map) => {
      const data = await tmdbSearch(kind, q);
      return data.results.filter((r) => isAnimeListing(kind, r)).map((r) => ({ ...map(r), mediaType: kind }));
    };
    const [shows, films] = await Promise.all([search('tv', mapTv), search('movie', mapMovie)]);
    return [...shows.slice(0, 8), ...films.slice(0, 5)];
  },

  async book(q) {
    return searchBooks(q);
  },

  async game(q) {
    const data = await rawgGet('/games', { search: q, page_size: 10 });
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
