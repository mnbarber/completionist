import { Router } from "express";
import mongoose from "mongoose";
import Completion from "../models/Completion.js";
import EpisodeLog from "../models/EpisodeLog.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

const STATUSES = ['want', 'current', 'done'];

function checkStatus(mediaType, status) {
  if (!STATUSES.includes(status)) return 'Invalid status.';
  if (status === 'current' && mediaType === 'movie') {
    return 'Movies cannot be marked as currently in progress.';
  }
  return null;
}

const DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

// Dates are optional, but if one is given it must look like 2026-12-04
function checkDate(value) {
  if (value === undefined || value === null || value === '') return null;
  const valid =
    typeof value === 'string' && DATE_FORMAT.test(value) && !Number.isNaN(Date.parse(value));
  return valid ? null : 'Dates must look like 2026-12-04.';
}

router.use(requireAuth); // everything below needs a logged-in user

router.get("/", async (req, res) => {
  const completions = await Completion.find({ userId: req.uid }).sort({
    finishedOn: -1,
    createdAt: -1,
  });
  res.json(completions);
});

router.post('/', async (req, res) => {
    const {
    mediaType, status = 'done', title, year, creator,
    rating, finishedOn, rewatch, notes, externalId, posterUrl,
  } = req.body;

  const problem = checkStatus(mediaType, status) ?? checkDate(finishedOn);
  if (problem) return res.status(400).json({ error: problem });

  const isDone = status === 'done';
  try {
    const completion = await Completion.create({
      mediaType, status, title, year, creator, notes, externalId, posterUrl,
      rating: isDone ? rating : undefined,
      finishedOn: isDone && finishedOn ? finishedOn : undefined,
      rewatch: isDone && rewatch === true,
      userId: req.uid,
    });
    res.status(201).json(completion);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PATCH /api/completions/:id: move to another status, or edit rating/date/notes
router.patch('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Not found' });
  }

  const completion = await Completion.findOne({ _id: req.params.id, userId: req.uid });
  if (!completion) return res.status(404).json({ error: 'Not found' });

  const { status, rating, finishedOn, rewatch, notes } = req.body;

  const dateProblem = checkDate(finishedOn);
  if (dateProblem) return res.status(400).json({ error: dateProblem });
  if (rating !== undefined && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) {
    return res.status(400).json({ error: 'Rating must be a whole number from 1 to 5.' });
  }
  const nextStatus = status ?? completion.status;

  const problem = checkStatus(completion.mediaType, nextStatus);
  if (problem) return res.status(400).json({ error: problem });

  completion.status = nextStatus;
  if (rating !== undefined) completion.rating = rating;
  if (finishedOn) completion.finishedOn = finishedOn;
  if (rewatch !== undefined) completion.rewatch = rewatch === true;

  try {
    await completion.save();
    res.json(completion);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete("/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: "Not found" });
  }
  const deleted = await Completion.findOneAndDelete({
    _id: req.params.id,
    userId: req.uid,
  });
  if (!deleted) return res.status(404).json({ error: "Not found" });
  await EpisodeLog.deleteMany({ userId: req.uid, completionId: deleted.id });
  res.status(204).end();
});

export default router;
