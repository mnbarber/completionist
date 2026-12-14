import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import PlexConnection from '../models/PlexConnection.js';
import { requireAuth } from '../middleware/auth.js';
import { decrypt, encrypt } from '../lib/crypto.js';
import { authUrl, checkPin, createPin, listServers, openServer } from '../lib/plex.js';
import PlexPlay from '../models/PlexPlay.js';
import mongoose from 'mongoose';
import Completion from '../models/Completion.js';
import EpisodeLog from '../models/EpisodeLog.js';
import Watch from '../models/Watch.js';
import PlayPrompt from '../models/PlayPrompt.js';
import { isValidRating } from '../lib/rating.js';
import { applyReview, refreshSummary } from '../lib/watches.js';
import { PROMPT_WINDOW, seasonOf, syncBatch } from '../lib/plexSync.js';
import { tmdbImage } from '../lib/media.js';
import { mapLimit } from '../lib/async.js';

import { isFullDate } from '../lib/dates.js';
const router = Router();
router.use(requireAuth);

function validZone(zone) {
  if (typeof zone !== 'string') return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

// If Plex says the sign-in is no longer valid, forget the token so the page asks to reconnect
async function handlePlexError(conn, err, res) {
  if (err.status === 401) {
    conn.token = undefined;
    await conn.save();
    return res
      .status(409)
      .json({ error: 'Your Plex sign-in expired. Please reconnect.', reconnect: true });
  }
  console.error('Plex request failed:', err.message);
  return res.status(502).json({ error: 'Could not reach Plex right now. Please try again.' });
}

// GET /api/plex: connection status. The token is never included.
router.get('/', async (req, res) => {
  const c = await PlexConnection.findOne({ userId: req.uid });
  res.json({
    connected: Boolean(c?.token),
    serverId: c?.serverId ?? null,
    serverName: c?.serverName ?? null,
    lastSyncAt: c?.lastSyncAt ?? null,
    autoSync: c?.autoSync ?? true,
    hasHistory: (c?.lastViewedAt ?? 0) > 0,
  });
});

// POST /api/plex/pin: start signing in. Returns the plex.tv page to approve on.
router.post('/pin', async (req, res) => {
  const existing = await PlexConnection.findOne({ userId: req.uid });
  const clientId = existing?.clientId ?? randomUUID();
  const timeZone = validZone(req.body.timeZone) ? req.body.timeZone : 'UTC';

  try {
    const pin = await createPin(clientId);
    await PlexConnection.findOneAndUpdate(
      { userId: req.uid },
      { $set: { clientId, timeZone, pending: { id: pin.id, code: pin.code } } },
      { upsert: true, setDefaultsOnInsert: true }
    );
    res.json({ url: authUrl(clientId, pin.code) });
  } catch (err) {
    console.error('Could not create a Plex PIN:', err.message);
    res.status(502).json({ error: 'Could not reach Plex. Please try again.' });
  }
});

// POST /api/plex/pin/check: has the sign-in been approved yet?
router.post('/pin/check', async (req, res) => {
  const conn = await PlexConnection.findOne({ userId: req.uid });
  if (!conn?.pending?.id) return res.status(400).json({ error: 'Start the sign-in first.' });

  try {
    const token = await checkPin(conn.clientId, conn.pending.id, conn.pending.code);
    if (!token) return res.json({ connected: false });

    conn.token = encrypt(token);
    conn.pending = undefined;
    await conn.save();
    res.json({ connected: true });
  } catch {
    res.status(400).json({ error: 'That sign-in expired. Please start again.' });
  }
});

// GET /api/plex/servers: the servers you can use, yours or shared with you
router.get('/servers', async (req, res) => {
  const conn = await PlexConnection.findOne({ userId: req.uid });
  if (!conn?.token) return res.status(400).json({ error: 'Connect Plex first.' });

  try {
    const servers = await listServers(conn.clientId, decrypt(conn.token));
    res.json(
      servers.map((s) => ({ id: s.clientIdentifier, name: s.name, owned: Boolean(s.owned) }))
    );
  } catch (err) {
    handlePlexError(conn, err, res);
  }
});

// PUT /api/plex/server with { serverId }
router.put('/server', async (req, res) => {
  const conn = await PlexConnection.findOne({ userId: req.uid });
  if (!conn?.token) return res.status(400).json({ error: 'Connect Plex first.' });

  try {
    const servers = await listServers(conn.clientId, decrypt(conn.token));
    const server = servers.find((s) => s.clientIdentifier === req.body.serverId);
    if (!server) return res.status(400).json({ error: 'That server is not available to you.' });

    if (conn.serverId !== server.clientIdentifier) conn.lastViewedAt = 0; // a new server starts fresh
    conn.serverId = server.clientIdentifier;
    conn.serverName = server.name;
    await conn.save();
    res.json({ serverName: server.name });
  } catch (err) {
    handlePlexError(conn, err, res);
  }
});

// POST /api/plex/sync with { offset, since, startFrom }: handles one page of plays
router.post('/sync', async (req, res) => {
  const conn = await PlexConnection.findOne({ userId: req.uid });
  if (!conn?.token || !conn.serverId) {
    return res.status(400).json({ error: 'Connect Plex and choose a server first.' });
  }

  const offset = Number.isInteger(req.body.offset) && req.body.offset >= 0 ? req.body.offset : 0;
  const startFrom = Number.isInteger(req.body.startFrom) ? req.body.startFrom : 0;
  // The same cut-off is used for every page of one sync
  const since = Number.isInteger(req.body.since) ? req.body.since : conn.lastViewedAt || startFrom;

  try {
    const plex = await openServer(conn.clientId, decrypt(conn.token), conn.serverId);
    const result = await syncBatch({ uid: req.uid, conn, plex, offset, since });
    res.json({ ...result, since });
  } catch (err) {
    handlePlexError(conn, err, res);
  }
});

// POST /api/plex/retry-unmatched: forget the plays that couldn't be matched, so a sync tries them again
router.post('/retry-unmatched', async (req, res) => {
  const conn = await PlexConnection.findOne({ userId: req.uid });
  if (!conn?.serverId) return res.status(400).json({ error: 'Choose a server first.' });

  await PlexPlay.deleteMany({ userId: req.uid, serverId: conn.serverId, outcome: 'unmatched' });
  conn.lastViewedAt = 0; // start from the beginning again (plays already handled are skipped)
  await conn.save();
  res.json({ ok: true });
});

// PATCH /api/plex with { autoSync }
router.patch('/', async (req, res) => {
  await PlexConnection.updateOne({ userId: req.uid }, { $set: { autoSync: req.body.autoSync === true } });
  res.json({ autoSync: req.body.autoSync === true });
});

// DELETE /api/plex: forget the token. The record of handled plays stays, so reconnecting won't repeat things.
router.delete('/', async (req, res) => {
  await PlexConnection.deleteOne({ userId: req.uid });
  res.status(204).end();
});

const describePrompt = (p, extra) => ({
  id: p.id,
  kind: p.kind,
  completionId: p.completionId,
  title: p.title,
  subtitle: p.subtitle,
  posterUrl: p.posterUrl,
  playedAt: p.playedAt,
  stillUrl: extra?.stillUrl ?? null,
  overview: extra?.overview ?? '',
});

// The episode's still and synopsis from TMDB, so you can remember which one you're rating.
// Seasons are cached (the sync already loaded most of them), and any failure just leaves them out.
async function episodeExtras(uid, prompts) {
  const extras = new Map();
  const episodes = prompts.filter((p) => p.kind === 'episode');
  if (episodes.length === 0) return extras;

  const ids = [...new Set(episodes.map((p) => p.completionId))].filter((id) =>
    mongoose.isValidObjectId(id)
  );
  const shows = await Completion.find({ _id: { $in: ids }, userId: uid }).select('externalId');
  const tmdbByEntry = new Map(
    shows.filter((s) => /^\d+$/.test(s.externalId ?? '')).map((s) => [s.id, s.externalId])
  );

  // One TMDB request per show season, a few at a time
  const seasonKeys = [
    ...new Set(
      episodes
        .filter((p) => tmdbByEntry.has(p.completionId))
        .map((p) => `${tmdbByEntry.get(p.completionId)}:${p.seasonNumber}`)
    ),
  ];
  const seasons = new Map();
  await mapLimit(seasonKeys, 4, async (key) => {
    const [tmdbId, number] = key.split(':');
    try {
      seasons.set(key, await seasonOf(tmdbId, Number(number)));
    } catch (err) {
      console.error(`Could not load season ${key} for the deck:`, err.message);
    }
  });

  for (const p of episodes) {
    const season = seasons.get(`${tmdbByEntry.get(p.completionId)}:${p.seasonNumber}`);
    const ep = season?.episodes?.find((e) => e.episode_number === p.episodeNumber);
    if (ep) {
      extras.set(p.id, { stillUrl: tmdbImage(ep.still_path, 'w500'), overview: ep.overview ?? '' });
    }
  }
  return extras;
}

// GET /api/plex/queue: the cards waiting for you, oldest first
router.get('/queue', async (req, res) => {
  const filter = { userId: req.uid, status: 'pending' };
  const [items, count] = await Promise.all([
    PlayPrompt.find(filter).sort({ playedAt: 1 }).limit(100),
    PlayPrompt.countDocuments(filter),
  ]);
  let extras = new Map();
  try {
    extras = await episodeExtras(req.uid, items);
  } catch (err) {
    console.error('Could not add episode details to the deck:', err.message);
  }
  res.json({ items: items.map((p) => describePrompt(p, extras.get(p.id))), count });
});

// POST /api/plex/queue/backfill: queue the last two weeks of plays you haven't rated yet
router.post('/queue/backfill', async (req, res) => {
  const since = new Date(Date.now() - PROMPT_WINDOW);
  const sinceDay = since.toISOString().slice(0, 10);

  const [watches, logs] = await Promise.all([
    Watch.find({
      userId: req.uid,
      mediaType: 'movie',
      rating: { $exists: false },
      finishedOn: { $gte: sinceDay },
    }).limit(200),
    EpisodeLog.find({
      userId: req.uid,
      rating: { $exists: false },
      watchedAt: { $gte: since },
    }).limit(300),
  ]);

  const ids = [...new Set([...watches.map((w) => w.completionId), ...logs.map((l) => l.completionId)])];
  const entries = await Completion.find({ _id: { $in: ids }, userId: req.uid });
  const byId = new Map(entries.map((e) => [e.id, e]));

  let queued = 0;
  for (const w of watches) {
    const entry = byId.get(w.completionId);
    if (!entry || !isFullDate(w.finishedOn)) continue;
    const result = await PlayPrompt.updateOne(
      { userId: req.uid, watchId: w.id },
      {
        $setOnInsert: {
          kind: 'movie',
          completionId: entry.id,
          title: entry.title,
          posterUrl: entry.posterUrl,
          playedAt: new Date(`${w.finishedOn}T12:00:00Z`),
        },
      },
      { upsert: true }
    );
    queued += result.upsertedCount;
  }

  for (const l of logs) {
    const entry = byId.get(l.completionId);
    if (!entry) continue;
    const result = await PlayPrompt.updateOne(
      {
        userId: req.uid,
        kind: 'episode',
        completionId: entry.id,
        seasonNumber: l.seasonNumber,
        episodeNumber: l.episodeNumber,
      },
      {
        $setOnInsert: {
          title: entry.title,
          subtitle: `S${l.seasonNumber}E${l.episodeNumber}`,
          posterUrl: entry.posterUrl,
          playedAt: l.watchedAt,
        },
      },
      { upsert: true }
    );
    queued += result.upsertedCount;
  }

  res.json({ queued });
});

// POST /api/plex/queue/skip-show with { completionId }: skip every waiting episode of one show
router.post('/queue/skip-show', async (req, res) => {
  const result = await PlayPrompt.updateMany(
    { userId: req.uid, kind: 'episode', completionId: String(req.body.completionId), status: 'pending' },
    { $set: { status: 'skipped' } }
  );
  res.json({ skipped: result.modifiedCount });
});

// POST /api/plex/queue/:id/rate with { rating, review, spoiler }
router.post('/queue/:id/rate', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Not found' });
  const prompt = await PlayPrompt.findOne({ _id: req.params.id, userId: req.uid, status: 'pending' });
  if (!prompt) return res.status(404).json({ error: 'Not found' });

  const { rating, review, spoiler } = req.body;
  if (!isValidRating(rating)) {
    return res.status(400).json({ error: 'Pick a rating from 0.5 to 5.' });
  }
  if (review !== undefined && review !== null && (typeof review !== 'string' || review.length > 5000)) {
    return res.status(400).json({ error: 'Reviews can be up to 5000 characters.' });
  }

  if (prompt.kind === 'movie') {
    const watch = await Watch.findOne({ _id: prompt.watchId, userId: req.uid });
    if (watch) {
      watch.rating = rating;
      await watch.save();

      const entry = await Completion.findOne({ _id: watch.completionId, userId: req.uid });
      if (entry) {
        // An undefined review leaves things as they are; text adds or changes it
        await applyReview(watch, entry, { review, spoiler });
        await refreshSummary(entry);
      }
    }
  } else {
    await EpisodeLog.updateOne(
      {
        userId: req.uid,
        completionId: prompt.completionId,
        seasonNumber: prompt.seasonNumber,
        episodeNumber: prompt.episodeNumber,
      },
      { $set: { rating } }
    );
  }

  prompt.status = 'done';
  await prompt.save();
  res.json({ ok: true });
});

// POST /api/plex/queue/:id/skip
router.post('/queue/:id/skip', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Not found' });
  const result = await PlayPrompt.updateOne(
    { _id: req.params.id, userId: req.uid, status: 'pending' },
    { $set: { status: 'skipped' } }
  );
  if (result.matchedCount === 0) return res.status(404).json({ error: 'Not found' });
  res.json({ ok: true });
});

export default router;