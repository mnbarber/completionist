import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { upcomingReleases } from '../lib/releases.js';

const router = Router();
router.use(requireAuth);

router.get('/upcoming', async (req, res) => {
  const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
  const data = await upcomingReleases(req.uid, { refresh });
  res.json(data);
});

export default router;
