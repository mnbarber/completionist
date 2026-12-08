import { Router } from 'express';
import EpisodeLog from '../models/EpisodeLog.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

// GET /api/stats/episodes: how many episodes I marked watched, per year
router.get('/episodes', async (req, res) => {
  const rows = await EpisodeLog.aggregate([
    { $match: { userId: req.uid, watchedAt: { $type: 'date' } } },
    { $group: { _id: { $year: '$watchedAt' }, count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);

  res.json(rows.map((r) => ({ year: r._id, count: r.count })));
});

export default router;