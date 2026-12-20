import { Router } from 'express';
import { authUnless } from '../middleware/auth.js';
import Completion from '../models/Completion.js';
import { collectionIdsFor, gameSeries, movieCollection } from '../lib/collections.js';
import { mapLimit } from '../lib/async.js';

const router = Router();
router.use(authUnless((req) => req.method === 'GET' && req.path !== '/mine'));

// GET /api/collections/mine
// Every movie collection you've touched: watched, watching, or saved one film from.
// Counts are worked out in the browser so they stay right as you log things.
router.get('/mine', async (req, res) => {
  try {
    const movies = await Completion.find(
      { userId: req.uid, mediaType: 'movie', externalId: { $type: 'string' } },
      { externalId: 1 }
    ).lean();

    const links = await collectionIdsFor(movies.map((m) => m.externalId));
    const ids = [...new Set([...links.values()].filter((id) => id != null))];

    const collections = await mapLimit(ids, 6, (id) => movieCollection(id).catch(() => null));

    // A "collection" of one film (or one plus an announced sequel) isn't much to complete
    res.json(collections.filter((c) => c && c.parts.filter((p) => p.released).length >= 2));
  } catch (err) {
    console.error('Collections failed:', err.message);
    res.status(502).json({ error: 'Could not load your collections right now.' });
  }
});

// GET /api/collections/movie/1241 (a TMDB collection id)
router.get('/movie/:id', async (req, res) => {
  if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'Unknown collection' });
  try {
    res.json(await movieCollection(req.params.id));
  } catch (err) {
    if (err.status === 404) return res.status(404).json({ error: "TMDB doesn't know that collection." });
    console.error('Collection failed:', err.message);
    res.status(502).json({ error: 'Could not load that collection right now.' });
  }
});

// GET /api/collections/game/3328 (a RAWG game id): the series that game is part of, or null
router.get('/game/:id', async (req, res) => {
  if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'Unknown game' });
  try {
    res.json(await gameSeries(req.params.id));
  } catch (err) {
    console.error('Game series failed:', err.message);
    res.status(502).json({ error: 'Could not load that series right now.' });
  }
});

export default router;
