import { Router } from 'express';
import mongoose from 'mongoose';
import Completion from '../models/Completion.js';
import EpisodeLog from '../models/EpisodeLog.js';
import { requireAuth } from '../middleware/auth.js';
import { tmdbGet, isAired } from '../lib/tmdb.js';
import { isValidRating } from '../lib/rating.js';

// mergeParams lets this router see the :id from the path it's mounted on
const router = Router({ mergeParams: true });
router.use(requireAuth);

// Everything below is about ONE TV entry that belongs to the logged-in user
router.use(async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Not found' });
  }
  const completion = await Completion.findOne({
    _id: req.params.id,
    userId: req.uid,
    mediaType: 'tv',
  });
  // The TMDB id goes into a URL, so only accept plain digits
  if (!completion || !/^\d+$/.test(completion.externalId ?? '')) {
    return res.status(404).json({ error: 'Not found' });
  }
  req.completion = completion;
  next();
});

const toInt = (value) => {
  const n = Number(value);
  return Number.isInteger(n) ? n : null;
};

// GET /api/completions/:id/episodes: every episode I've logged for this show
router.get('/', async (req, res) => {
  const logs = await EpisodeLog.find({ userId: req.uid, completionId: req.completion.id });
  res.json(logs);
});

// GET .../episodes/show: show info and its list of seasons
router.get('/show', async (req, res) => {
  try {
    const show = await tmdbGet(`/tv/${req.completion.externalId}`);
    res.json({
      name: show.name,
      overview: show.overview,
      seasons: show.seasons.map((s) => ({
        seasonNumber: s.season_number,
        name: s.name,
        episodeCount: s.episode_count,
      })),
    });
  } catch (err) {
    console.error('TMDB show lookup failed:', err.message);
    res.status(502).json({ error: 'Could not load show details' });
  }
});

// GET .../episodes/seasons/2: the episodes in one season
router.get('/seasons/:season', async (req, res) => {
  const season = toInt(req.params.season);
  if (season === null || season < 0) return res.status(400).json({ error: 'Invalid season' });

  try {
    const data = await tmdbGet(`/tv/${req.completion.externalId}/season/${season}`);
    res.json({
      seasonNumber: data.season_number,
      name: data.name,
      episodes: data.episodes.map((e) => ({
        episodeNumber: e.episode_number,
        name: e.name,
        airDate: e.air_date ?? null,
        runtime: e.runtime ?? null,
        aired: isAired(e.air_date),
      })),
    });
  } catch (err) {
    console.error('TMDB season lookup failed:', err.message);
    res.status(502).json({ error: 'Could not load that season' });
  }
});

// PUT .../seasons/2/episodes/5: mark watched, and optionally set or clear a rating
router.put('/seasons/:season/episodes/:episode', async (req, res) => {
  const season = toInt(req.params.season);
  const episode = toInt(req.params.episode);
  if (season === null || season < 0 || episode === null || episode < 1) {
    return res.status(400).json({ error: 'Invalid episode' });
  }

  const { rating } = req.body;
  if (rating !== undefined && rating !== null && !isValidRating(rating)) {
    return res.status(400).json({ error: 'Rating must go from 0.5 to 5 in half-star steps.' });
  }

  const update = { $setOnInsert: { watchedAt: new Date() } };
  if (rating === null) update.$unset = { rating: '' };
  else if (rating !== undefined) update.$set = { rating };

  const log = await EpisodeLog.findOneAndUpdate(
    {
      userId: req.uid,
      completionId: req.completion.id,
      seasonNumber: season,
      episodeNumber: episode,
    },
    update,
    { upsert: true, new: true, runValidators: true }
  );
  res.json(log);
});

// DELETE .../seasons/2/episodes/5: mark unwatched (this also drops its rating)
router.delete('/seasons/:season/episodes/:episode', async (req, res) => {
  const season = toInt(req.params.season);
  const episode = toInt(req.params.episode);
  if (season === null || season < 0 || episode === null || episode < 1) {
    return res.status(400).json({ error: 'Invalid episode' });
  }

  await EpisodeLog.deleteOne({
    userId: req.uid,
    completionId: req.completion.id,
    seasonNumber: season,
    episodeNumber: episode,
  });
  res.status(204).end();
});

// POST .../episodes/bulk: mark or clear a whole season, or the whole show
router.post('/bulk', async (req, res) => {
  const { scope, watched } = req.body;
  const season = scope === 'season' ? toInt(req.body.seasonNumber) : null;
  // Optional, for a season: only episodes from..to (an anime season inside a longer TMDB one)
  const hasRange = scope === 'season' && (req.body.fromEpisode != null || req.body.toEpisode != null);
  const from = hasRange ? toInt(req.body.fromEpisode) : null;
  const to = hasRange ? toInt(req.body.toEpisode) : null;
  const invalid =
    !['season', 'show'].includes(scope) ||
    typeof watched !== 'boolean' ||
    (scope === 'season' && (season === null || season < 0)) ||
    (hasRange && (from === null || to === null || from < 1 || to < from));
  if (invalid) return res.status(400).json({ error: 'Invalid request' });

  const base = { userId: req.uid, completionId: req.completion.id };
  const inRange = (n) => !hasRange || (n >= from && n <= to);
  const tmdbId = req.completion.externalId;

  try {
    if (!watched) {
      await EpisodeLog.deleteMany(
        scope === 'season'
          ? { ...base, seasonNumber: season, ...(hasRange ? { episodeNumber: { $gte: from, $lte: to } } : {}) }
          : base
      );
    } else {
      let seasonNumbers = [season];
      if (scope === 'show') {
        const show = await tmdbGet(`/tv/${tmdbId}`);
        // Skip season 0, which is specials and behind-the-scenes extras
        seasonNumbers = show.seasons.map((s) => s.season_number).filter((n) => n > 0);
      }

      const seasons = await Promise.all(
        seasonNumbers.map((n) => tmdbGet(`/tv/${tmdbId}/season/${n}`))
      );

      const ops = seasons.flatMap((s) =>
        s.episodes
          .filter((e) => isAired(e.air_date) && inRange(e.episode_number))
          .map((e) => ({
            updateOne: {
              filter: { ...base, seasonNumber: s.season_number, episodeNumber: e.episode_number },
              update: { $setOnInsert: { watchedAt: new Date() } },
              upsert: true,
            },
          }))
      );
      if (ops.length) await EpisodeLog.bulkWrite(ops);
    }

    res.json(await EpisodeLog.find(base));
  } catch (err) {
    console.error('Bulk episode update failed:', err.message);
    res.status(502).json({ error: 'Could not update episodes' });
  }
});

export default router;