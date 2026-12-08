import { Router } from 'express';
import Goal from '../models/Goal.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const TYPES = ['movie', 'tv', 'book', 'game'];
const validYear = (year) => Number.isInteger(year) && year >= 2000 && year <= 2100;

// GET /api/goals/2027: my goals for that year
router.get('/:year', async (req, res) => {
  const year = Number(req.params.year);
  if (!validYear(year)) return res.status(400).json({ error: 'Invalid year' });

  res.json(await Goal.find({ userId: req.uid, year }));
});

// PUT /api/goals/2027/book with { "target": 20 }: set (or change) a goal
router.put('/:year/:mediaType', async (req, res) => {
  const year = Number(req.params.year);
  const { mediaType } = req.params;
  const { target } = req.body;

  if (!validYear(year) || !TYPES.includes(mediaType)) {
    return res.status(400).json({ error: 'Invalid goal' });
  }
  if (!Number.isInteger(target) || target < 1 || target > 1000) {
    return res.status(400).json({ error: 'Target must be a whole number from 1 to 1000.' });
  }

  const goal = await Goal.findOneAndUpdate(
    { userId: req.uid, year, mediaType },
    { $set: { target } },
    { upsert: true, new: true }
  );
  res.json(goal);
});

// DELETE /api/goals/2027/book
router.delete('/:year/:mediaType', async (req, res) => {
  const year = Number(req.params.year);
  const { mediaType } = req.params;
  if (!validYear(year) || !TYPES.includes(mediaType)) {
    return res.status(400).json({ error: 'Invalid goal' });
  }

  await Goal.deleteOne({ userId: req.uid, year, mediaType });
  res.status(204).end();
});

export default router;