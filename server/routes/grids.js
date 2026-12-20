import { Router } from 'express';
import User from '../models/User.js';
import EpisodeLog from '../models/EpisodeLog.js';
import { authUnless, readsArePublic } from '../middleware/auth.js';

const router = Router();
router.use(authUnless(readsArePublic));

// GET /api/grids/megan: every logged episode for that person, grouped by show entry
router.get('/:username', async (req, res) => {
  const user = await User.findOne({ username: req.params.username.toLowerCase() });
  if (!user) return res.status(404).json({ error: 'User not found' });

  const logs = await EpisodeLog.find({ userId: user.uid })
    .select('completionId seasonNumber episodeNumber rating')
    .lean();

  // { "<entry id>": [ { s: season, e: episode, r: rating }, ... ] }, short keys keep it small
  const grids = {};
  for (const log of logs) {
    (grids[log.completionId] ??= []).push({
      s: log.seasonNumber,
      e: log.episodeNumber,
      ...(log.rating ? { r: log.rating } : {}),
    });
  }

  res.json(grids);
});

export default router;