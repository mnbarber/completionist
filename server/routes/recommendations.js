import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { RECOMMENDABLE, recommendFor } from '../lib/recommend.js';

const router = Router();
router.use(requireAuth);

// GET /api/recommendations/movie?day=2026-12-14: titles like the ones you finished and liked.
// The day is the browser's own date, so the picks change at your midnight, not the server's.
router.get('/:type', async (req, res) => {
  if (!RECOMMENDABLE.includes(req.params.type)) {
    return res.status(400).json({ error: 'Unknown media type' });
  }

  try {
    res.json(await recommendFor(req.uid, req.params.type, req.query.day));
  } catch (err) {
    console.error(`Recommendations (${req.params.type}) failed:`, err.message);
    res.status(502).json({ error: 'Could not load recommendations' });
  }
});

export default router;