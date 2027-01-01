import { Router } from 'express';
import mongoose from 'mongoose';
import { requireAuth } from '../middleware/auth.js';
import { upNextFor } from '../lib/upNext.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  const completionId = typeof req.query.completionId === 'string' ? req.query.completionId : undefined;
  if (completionId && !mongoose.isValidObjectId(completionId)) {
    return res.status(400).json({ error: 'Invalid show id.' });
  }
  const items = await upNextFor(req.uid, { completionId });
  res.json(items);
});

export default router;
