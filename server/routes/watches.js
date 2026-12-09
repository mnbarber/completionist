import { Router } from 'express';
import mongoose from 'mongoose';
import Completion from '../models/Completion.js';
import Watch from '../models/Watch.js';
import { requireAuth } from '../middleware/auth.js';
import { isValidRating } from '../lib/rating.js';
import { addWatches, refreshSummary } from '../lib/watches.js';

const router = Router();
const DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

// Returns an error message, or null when the fields are fine
function checkWatchFields({ rating, finishedOn, notes }) {
  if (rating !== undefined && rating !== null && !isValidRating(rating)) {
    return 'Rating must go from 0.5 to 5 in half-star steps.';
  }
  const badDate =
    finishedOn !== undefined &&
    finishedOn !== null &&
    finishedOn !== '' &&
    !(typeof finishedOn === 'string' && DATE_FORMAT.test(finishedOn) && !Number.isNaN(Date.parse(finishedOn)));
  if (badDate) return 'Dates must look like 2026-12-04.';
  if (notes !== undefined && (typeof notes !== 'string' || notes.length > 2000)) {
    return 'Notes can be up to 2000 characters.';
  }
  return null;
}

// GET /api/watches: every watch I've logged (stats and goals use this)
router.get('/watches', requireAuth, async (req, res) => {
  res.json(await Watch.find({ userId: req.uid }));
});

// POST /api/completions/:id/watches: log another watch of something I've finished
router.post('/completions/:id/watches', requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Not found' });

  const completion = await Completion.findOne({ _id: req.params.id, userId: req.uid });
  if (!completion) return res.status(404).json({ error: 'Not found' });
  if (completion.status !== 'done') {
    return res.status(400).json({ error: 'Finish it first, then you can log more watches.' });
  }

  const problem = checkWatchFields(req.body);
  if (problem) return res.status(400).json({ error: problem });

  const { rating, finishedOn, rewatch, notes } = req.body;
  try {
    const [watch] = await addWatches(completion, [
      {
        rating: rating ?? undefined,
        finishedOn: finishedOn || undefined,
        rewatch: rewatch !== false, // another watch is a rewatch unless told otherwise
        notes: (notes ?? '').trim(),
      },
    ]);
    res.status(201).json({ entry: completion, watch });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PATCH /api/watches/:watchId: edit one watch (null clears a rating or date)
router.patch('/watches/:watchId', requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.watchId)) {
    return res.status(404).json({ error: 'Not found' });
  }
  const watch = await Watch.findOne({ _id: req.params.watchId, userId: req.uid });
  if (!watch) return res.status(404).json({ error: 'Not found' });

  const problem = checkWatchFields(req.body);
  if (problem) return res.status(400).json({ error: problem });

  const { rating, finishedOn, rewatch, notes } = req.body;
  if (rating !== undefined) watch.rating = rating ?? undefined;
  if (finishedOn !== undefined) watch.finishedOn = finishedOn || undefined;
  if (rewatch !== undefined) watch.rewatch = rewatch === true;
  if (notes !== undefined) watch.notes = notes.trim();

  try {
    await watch.save();
    const completion = await Completion.findOne({ _id: watch.completionId, userId: req.uid });
    if (completion) await refreshSummary(completion);
    res.json({ entry: completion, watch });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/watches/:watchId: remove one watch (an entry keeps at least one)
router.delete('/watches/:watchId', requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.watchId)) {
    return res.status(404).json({ error: 'Not found' });
  }
  const watch = await Watch.findOne({ _id: req.params.watchId, userId: req.uid });
  if (!watch) return res.status(404).json({ error: 'Not found' });

  const count = await Watch.countDocuments({ completionId: watch.completionId });
  if (count <= 1) {
    return res
      .status(400)
      .json({ error: 'An entry needs at least one watch. Delete the entry instead.' });
  }

  await watch.deleteOne();
  const completion = await Completion.findOne({ _id: watch.completionId, userId: req.uid });
  if (completion) await refreshSummary(completion);
  res.json({ entry: completion });
});

export default router;