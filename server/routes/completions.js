import { Router } from "express";
import mongoose from "mongoose";
import Completion from "../models/Completion.js";
import EpisodeLog from "../models/EpisodeLog.js";
import { requireAuth } from "../middleware/auth.js";
import { isValidRating } from "../lib/rating.js";
import { isFinishDate } from '../lib/dates.js';
import Watch from '../models/Watch.js';
import { addWatches, refreshSummary, byLatest } from '../lib/watches.js';
import Review from '../models/Review.js';
import { flagLibrary } from '../lib/anime.js';

const router = Router();

// dropped: started (or meant to) and gave up. It can be picked back up or finished later.
const STATUSES = ['want', 'current', 'done', 'dropped'];

function checkStatus(mediaType, status) {
  if (!STATUSES.includes(status)) return 'Invalid status.';
  if (status === 'current' && mediaType === 'movie') {
    return 'Movies cannot be marked as currently in progress.';
  }
  return null;
}

// The day in the user's own time zone if the client sent one, else the server's
function today(sent) {
  return typeof sent === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sent) ? sent : new Date().toISOString().slice(0, 10);
}

// Dates are optional, but if one is given it must be a day, a month, or a year
function checkDate(value) {
  if (value === undefined || value === null || value === '') return null;
  return isFinishDate(value) ? null : 'Dates must look like 2026-12-04, 2026-12, or 2026.';
}

router.use(requireAuth); // everything below needs a logged-in user

router.get("/", async (req, res) => {
  await flagLibrary(req.uid); // sort out which shows and films are anime, if any aren't yet
  const completions = await Completion.find({ userId: req.uid }).sort({
    finishedOn: -1,
    createdAt: -1,
  });
  res.json(completions);
});

router.post('/', async (req, res) => {
  const {
    mediaType, status = 'done', title, year, creator,
    rating, finishedOn, rewatch, review, spoiler, externalId, posterUrl,
  } = req.body;

  const problem = checkStatus(mediaType, status) ?? checkDate(finishedOn);
  if (problem) return res.status(400).json({ error: problem });

  if (status === 'done' && rating !== undefined && !isValidRating(rating)) {
    return res.status(400).json({ error: 'Rating must go from 0.5 to 5 in half-star steps.' });
  }
  if (review !== undefined && review !== null && (typeof review !== 'string' || review.length > 5000)) {
    return res.status(400).json({ error: 'Reviews can be up to 5000 characters.' });
  }

  if (externalId) {
    const existing = await Completion.findOne({ userId: req.uid, mediaType, externalId });
    if (existing) {
      return res.status(409).json({ error: 'That one is already in your library.' });
    }
  }

  const isDone = status === 'done';
  let completion;
  try {
    completion = await Completion.create({
      mediaType, status, title, year, creator, externalId, posterUrl,
      droppedOn: status === 'dropped' ? today(req.body.today) : undefined,
      userId: req.uid,
    });

    // A finished entry starts with its first log, and its review if it has one
    if (isDone) {
      await addWatches(completion, [
        { rating, finishedOn: finishedOn || undefined, rewatch: rewatch === true, review, spoiler },
      ]);
    }
    res.status(201).json(completion);
  } catch (err) {
    // Don't leave a finished entry behind with no log
    if (completion && isDone) await Completion.deleteOne({ _id: completion._id });
    if (err.code === 11000) {
      return res.status(409).json({ error: 'That one is already in your library.' });
    }
    res.status(400).json({ error: err.message });
  }
});

router.patch('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Not found' });
  }

  const completion = await Completion.findOne({ _id: req.params.id, userId: req.uid });
  if (!completion) return res.status(404).json({ error: 'Not found' });

  const { status, rating, finishedOn, rewatch, review, spoiler } = req.body;
  const nextStatus = status ?? completion.status;

  const problem = checkStatus(completion.mediaType, nextStatus) ?? checkDate(finishedOn);
  if (problem) return res.status(400).json({ error: problem });

  if (rating !== undefined && !isValidRating(rating)) {
    return res.status(400).json({ error: 'Rating must go from 0.5 to 5 in half-star steps.' });
  }
  if (review !== undefined && review !== null && (typeof review !== 'string' || review.length > 5000)) {
    return res.status(400).json({ error: 'Reviews can be up to 5000 characters.' });
  }

  const wasDone = completion.status === 'done';
  if (wasDone && nextStatus !== 'done') {
    return res.status(400).json({ error: 'A finished entry cannot be moved back.' });
  }

  try {
    if (!wasDone && nextStatus === 'done') {
      // Finishing: this becomes the first log
      completion.status = 'done';
      await completion.save();
      await addWatches(completion, [
        { rating, finishedOn: finishedOn || undefined, rewatch: rewatch === true, review, spoiler },
      ]);
    } else if (wasDone) {
      // Quick edits to a finished entry change its latest log (reviews are edited per log)
      const [latest] = (await Watch.find({ completionId: completion.id })).sort(byLatest);
      if (latest) {
        if (rating !== undefined) latest.rating = rating;
        if (finishedOn === null) latest.finishedOn = undefined; // null removes the date
        else if (finishedOn) latest.finishedOn = finishedOn;
        if (rewatch !== undefined) latest.rewatch = rewatch === true;
        await latest.save();
        await refreshSummary(completion);
      }
    } else {
      completion.status = nextStatus;
      completion.droppedOn = nextStatus === 'dropped' ? today(req.body.today) : undefined;
      await completion.save();
    }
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
  await Watch.deleteMany({ userId: req.uid, completionId: deleted.id });
  await Review.deleteMany({ userId: req.uid, completionId: deleted.id });
  res.status(204).end();
});

export default router;
