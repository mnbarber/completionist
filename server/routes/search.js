import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const tmdbHeaders = () => ({
  Authorization: `Bearer ${process.env.TMDB_TOKEN}`,
  accept: 'application/json',
});

async function getJson(url, headers = {}) {
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`Upstream returned ${response.status}`);
  return response.json();
}

const toYear = (value) => (value ? Number(String(value).slice(0, 4)) || null : null);
const tmdbPoster = (path) => (path ? `https://image.tmdb.org/t/p/w185${path}` : null);

const providers = {
  async movie(q) {
    const url = new URL('https://api.themoviedb.org/3/search/movie');
    url.searchParams.set('query', q);
    url.searchParams.set('include_adult', 'false');
    const data = await getJson(url, tmdbHeaders());
    return data.results.slice(0, 10).map((m) => ({
      externalId: String(m.id),
      title: m.title,
      year: toYear(m.release_date),
      posterUrl: tmdbPoster(m.poster_path),
      creator: null,
    }));
  },

  async tv(q) {
    const url = new URL('https://api.themoviedb.org/3/search/tv');
    url.searchParams.set('query', q);
    url.searchParams.set('include_adult', 'false');
    const data = await getJson(url, tmdbHeaders());
    return data.results.slice(0, 10).map((s) => ({
      externalId: String(s.id),
      title: s.name,
      year: toYear(s.first_air_date),
      posterUrl: tmdbPoster(s.poster_path),
      creator: null,
    }));
  },

  async book(q) {
    const url = new URL('https://openlibrary.org/search.json');
    url.searchParams.set('q', q);
    url.searchParams.set('limit', '10');
    url.searchParams.set('fields', 'key,title,author_name,first_publish_year,cover_i');
    const data = await getJson(url);
    return data.docs.map((b) => ({
      externalId: b.key,
      title: b.title,
      year: b.first_publish_year ?? null,
      posterUrl: b.cover_i ? `https://covers.openlibrary.org/b/id/${b.cover_i}-M.jpg` : null,
      creator: b.author_name?.[0] ?? null,
    }));
  },

  async game(q) {
    const url = new URL('https://api.rawg.io/api/games');
    url.searchParams.set('key', process.env.RAWG_KEY);
    url.searchParams.set('search', q);
    url.searchParams.set('page_size', '10');
    const data = await getJson(url);
    return data.results.map((g) => ({
      externalId: String(g.id),
      title: g.name,
      year: toYear(g.released),
      posterUrl: g.background_image ?? null,
      creator: null,
    }));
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
    res.json(results.map((r) => ({ ...r, mediaType: type })));
  } catch (err) {
    console.error(`Search (${type}) failed:`, err.message);
    res.status(502).json({ error: 'Search failed' });
  }
});

export default router;