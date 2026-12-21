import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import Completion from '../models/Completion.js';
import SteamConnection from '../models/SteamConnection.js';
import SteamGame from '../models/SteamGame.js';
import SteamPrompt from '../models/SteamPrompt.js';
import SteamApp from '../models/SteamApp.js';
import Watch from '../models/Watch.js';
import { authUnless } from '../middleware/auth.js';
import { isValidRating } from '../lib/rating.js';
import { isFullDate } from '../lib/dates.js';
import { mapGame } from '../lib/media.js';
import { mapLimit } from '../lib/async.js';
import { addWatches } from '../lib/watches.js';
import {
  achievementSchema,
  appIdForRawg,
  openIdUrl,
  playerSummary,
  rawgGame,
  resolveProfile,
  verifyOpenId,
} from '../lib/steam.js';
import { MIN_PLAY, mergeAchievements, syncBatch } from '../lib/steamSync.js';

const router = Router();
router.use(authUnless((req) => req.method === 'GET' && req.path.startsWith('/achievements/game/')));

const CLIENT = process.env.CLIENT_ORIGIN || 'http://localhost:4200';
const returnTo = (state) => `${CLIENT}/steam?state=${state}`;

const PRIVATE =
  "Steam isn't sharing your games. On Steam, open Edit Profile → Privacy Settings and set Game details to Public, then sync again.";

function validZone(zone) {
  if (typeof zone !== 'string') return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

function steamError(err, res, what) {
  if (err.private) return res.status(409).json({ error: PRIVATE, private: true });
  console.error(`Steam ${what} failed:`, err.message);
  res.status(502).json({ error: 'Could not reach Steam right now. Please try again.' });
}

// Link a Steam account. A different account than before starts with a clean slate.
async function link(uid, steamId) {
  const conn = await SteamConnection.findOne({ userId: uid });
  if (conn?.steamId && conn.steamId !== steamId) {
    await Promise.all([
      SteamGame.deleteMany({ userId: uid }),
      SteamPrompt.deleteMany({ userId: uid, status: 'pending' }),
    ]);
  }

  const summary = await playerSummary(steamId).catch(() => null);
  return SteamConnection.findOneAndUpdate(
    { userId: uid },
    {
      $set: { steamId, personaName: summary?.personaName ?? '', avatarUrl: summary?.avatarUrl ?? null },
      $unset: { state: 1 },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

// GET /api/steam: connection status
router.get('/', async (req, res) => {
  const c = await SteamConnection.findOne({ userId: req.uid });
  const connected = Boolean(c?.steamId);
  const unmatched = connected
    ? await SteamGame.find({ userId: req.uid, rawgId: null, playtime: { $gte: MIN_PLAY } })
        .sort({ playtime: -1 })
        .limit(100)
        .select('name')
    : [];
  res.json({
    connected,
    personaName: c?.personaName ?? null,
    avatarUrl: c?.avatarUrl ?? null,
    profileUrl: connected ? `https://steamcommunity.com/profiles/${c.steamId}` : null,
    lastSyncAt: c?.lastSyncAt ?? null,
    autoSync: c?.autoSync ?? true,
    unmatched: unmatched.map((g) => g.name),
  });
});

// POST /api/steam/openid/start with { timeZone }: where to send you to sign in through Steam
router.post('/openid/start', async (req, res) => {
  const state = randomUUID();
  const $set = { state };
  if (validZone(req.body.timeZone)) $set.timeZone = req.body.timeZone;
  await SteamConnection.updateOne({ userId: req.uid }, { $set }, { upsert: true, setDefaultsOnInsert: true });
  res.json({ url: openIdUrl(returnTo(state), CLIENT) });
});

// POST /api/steam/openid/verify with { params }: what Steam sent back after signing in
router.post('/openid/verify', async (req, res) => {
  const conn = await SteamConnection.findOne({ userId: req.uid });
  const params = req.body.params && typeof req.body.params === 'object' ? req.body.params : {};
  if (!conn?.state) return res.status(400).json({ error: 'That sign-in has expired. Please try again.' });

  try {
    const steamId = await verifyOpenId(params, returnTo(conn.state));
    if (!steamId) return res.status(400).json({ error: 'Steam could not confirm that sign-in. Please try again.' });
    const linked = await link(req.uid, steamId);
    res.json({ connected: true, personaName: linked.personaName });
  } catch (err) {
    steamError(err, res, 'sign-in');
  }
});

// PUT /api/steam/profile with { profile, timeZone }: connect by pasting a profile link instead
router.put('/profile', async (req, res) => {
  try {
    const steamId = await resolveProfile(req.body.profile);
    if (!steamId) {
      return res.status(400).json({ error: "Couldn't find that Steam profile. Paste the link from your profile page." });
    }
    const linked = await link(req.uid, steamId);
    if (validZone(req.body.timeZone)) {
      linked.timeZone = req.body.timeZone;
      await linked.save();
    }
    res.json({ connected: true, personaName: linked.personaName });
  } catch (err) {
    steamError(err, res, 'profile lookup');
  }
});

// POST /api/steam/sync with { offset, timeZone }: one page of games
router.post('/sync', async (req, res) => {
  const conn = await SteamConnection.findOne({ userId: req.uid });
  if (!conn?.steamId) return res.status(400).json({ error: 'Connect Steam first.' });

  if (validZone(req.body.timeZone) && conn.timeZone !== req.body.timeZone) conn.timeZone = req.body.timeZone;
  const offset = Number.isInteger(req.body.offset) && req.body.offset >= 0 ? req.body.offset : 0;

  try {
    res.json(await syncBatch({ uid: req.uid, conn, offset }));
  } catch (err) {
    steamError(err, res, 'sync');
  }
});

// POST /api/steam/retry-unmatched: look the unmatched games up again on the next sync
router.post('/retry-unmatched', async (req, res) => {
  const games = await SteamGame.find({ userId: req.uid, rawgId: null }).select('appId');
  const appIds = games.map((g) => g.appId);
  await Promise.all([
    SteamApp.updateMany({ appId: { $in: appIds }, rawgId: null }, { $set: { checkedAt: new Date(0) } }),
    SteamGame.deleteMany({ userId: req.uid, rawgId: null }),
  ]);
  res.json({ ok: true });
});

// PATCH /api/steam with { autoSync }
router.patch('/', async (req, res) => {
  await SteamConnection.updateOne({ userId: req.uid }, { $set: { autoSync: req.body.autoSync === true } });
  res.json({ autoSync: req.body.autoSync === true });
});

// DELETE /api/steam: unlink. What we noted about your games stays, so reconnecting doesn't repeat anything.
router.delete('/', async (req, res) => {
  await Promise.all([
    SteamConnection.deleteOne({ userId: req.uid }),
    SteamPrompt.deleteMany({ userId: req.uid, status: 'pending' }),
  ]);
  res.status(204).end();
});

// ---- "Finished it?" cards ----

const describePrompt = (p) => ({
  id: p.id,
  rawgId: p.rawgId,
  title: p.title,
  posterUrl: p.posterUrl ?? null,
  year: p.year ?? null,
  playtime: p.playtime ?? 0,
  lastPlayed: p.lastPlayed ? new Date(p.lastPlayed * 1000).toISOString() : null,
  achieved: p.achieved ?? 0,
  total: p.total ?? 0,
});

// GET /api/steam/queue: cards waiting for you, most recently played first
router.get('/queue', async (req, res) => {
  const filter = { userId: req.uid, status: 'pending' };
  const [items, count] = await Promise.all([
    SteamPrompt.find(filter).sort({ lastPlayed: -1 }).limit(100),
    SteamPrompt.countDocuments(filter),
  ]);
  res.json({ items: items.map(describePrompt), count });
});

async function pendingPrompt(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(404).json({ error: 'Not found' });
    return null;
  }
  const prompt = await SteamPrompt.findOne({ _id: req.params.id, userId: req.uid, status: 'pending' });
  if (!prompt) res.status(404).json({ error: 'Not found' });
  return prompt;
}

// POST /api/steam/queue/:id/finish with { rating?, finishedOn?, review? }: yes, I finished it
router.post('/queue/:id/finish', async (req, res) => {
  const { rating, finishedOn, review } = req.body;
  if (rating !== undefined && rating !== null && !isValidRating(rating)) {
    return res.status(400).json({ error: 'Pick a rating from 0.5 to 5.' });
  }
  if (finishedOn !== undefined && finishedOn !== null && !isFullDate(finishedOn)) {
    return res.status(400).json({ error: 'That date doesn’t look right.' });
  }
  if (review !== undefined && review !== null && (typeof review !== 'string' || review.length > 5000)) {
    return res.status(400).json({ error: 'Reviews can be up to 5000 characters.' });
  }

  const prompt = await pendingPrompt(req, res);
  if (!prompt) return;

  let entry = await Completion.findOne({ userId: req.uid, mediaType: 'game', externalId: prompt.rawgId });
  if (entry?.status !== 'done') {
    const before = entry?.status;
    const created = !entry;
    if (created) {
      const meta = mapGame(await rawgGame(prompt.rawgId));
      entry = await Completion.create({
        userId: req.uid,
        mediaType: 'game',
        status: 'done',
        title: meta.title,
        year: meta.year ?? undefined,
        externalId: prompt.rawgId,
        posterUrl: meta.posterUrl ?? undefined,
      });
    } else {
      entry.status = 'done';
      await entry.save();
    }

    try {
      await addWatches(entry, [
        { rating: rating ?? undefined, finishedOn: finishedOn ?? undefined, rewatch: false, review: review || undefined },
      ]);
    } catch (err) {
      if (created) await Completion.deleteOne({ _id: entry._id });
      else {
        entry.status = before;
        await entry.save();
      }
      throw err;
    }
    await SteamGame.updateOne({ userId: req.uid, appId: prompt.appId }, { $set: { completionId: entry.id } });
  }

  prompt.status = 'done';
  await prompt.save();
  res.json({ ok: true, completionId: entry.id });
});

// POST /api/steam/queue/:id/later: not yet. Asks again if you play it some more and stop again.
router.post('/queue/:id/later', async (req, res) => {
  const prompt = await pendingPrompt(req, res);
  if (!prompt) return;
  prompt.status = 'later';
  await prompt.save();
  res.json({ ok: true });
});

// POST /api/steam/queue/:id/dnf: didn't finish. Never asks again, and the game moves to
// Dropped in your library (it's added there if it wasn't in it yet).
router.post('/queue/:id/dnf', async (req, res) => {
  const prompt = await pendingPrompt(req, res);
  if (!prompt) return;

  const led = await SteamGame.findOne({ userId: req.uid, appId: prompt.appId });
  let entry =
    led?.completionId && mongoose.isValidObjectId(led.completionId)
      ? await Completion.findOne({ _id: led.completionId, userId: req.uid })
      : await Completion.findOne({ userId: req.uid, mediaType: 'game', externalId: String(prompt.rawgId) });
  const deletedHere = !entry && led?.completionId; // you removed it from your library; leave it gone

  if (entry && entry.status !== 'done') {
    entry.status = 'dropped';
    entry.droppedOn = new Date().toISOString().slice(0, 10);
    await entry.save();
  } else if (!entry && !deletedHere) {
    entry = await Completion.create({
      userId: req.uid,
      mediaType: 'game',
      status: 'dropped',
      droppedOn: new Date().toISOString().slice(0, 10),
      title: prompt.title,
      year: prompt.year ?? undefined,
      posterUrl: prompt.posterUrl ?? undefined,
      externalId: String(prompt.rawgId),
    });
    if (led) {
      led.completionId = entry.id;
      led.addedBySync = true;
      await led.save();
    }
  }

  prompt.status = 'dnf';
  await prompt.save();
  res.json({ ok: true, changed: Boolean(entry) });
});

// ---- Achievements ----

// GET /api/steam/achievements: yours, for the games in your library, keyed by library entry
router.get('/achievements', async (req, res) => {
  const games = await SteamGame.find({ userId: req.uid, rawgId: { $ne: null }, total: { $gt: 0 } }).select(
    'appId rawgId unlocks'
  );
  if (games.length === 0) return res.json({});

  const entries = await Completion.find({
    userId: req.uid,
    mediaType: 'game',
    status: { $in: ['current', 'done'] },
    externalId: { $in: games.map((g) => g.rawgId) },
  }).select('externalId');
  const entryFor = new Map(entries.map((e) => [e.externalId, e.id]));
  const shown = games.filter((g) => entryFor.has(g.rawgId));

  const out = {};
  await mapLimit(shown, 6, async (g) => {
    try {
      const schema = await achievementSchema(g.appId);
      if (schema) out[entryFor.get(g.rawgId)] = { appId: g.appId, ...mergeAchievements(schema, g.unlocks) };
    } catch (err) {
      console.error(`Achievements for ${g.appId} failed:`, err.message);
    }
  });
  res.json(out);
});

// GET /api/steam/achievements/game/:rawgId: a game's achievements, with yours lit up if you play it on Steam
router.get('/achievements/game/:rawgId', async (req, res) => {
  if (!/^\d+$/.test(req.params.rawgId)) return res.status(400).json({ error: 'Unknown game' });

  try {
    const appId = await appIdForRawg(req.params.rawgId);
    const schema = appId ? await achievementSchema(appId) : null;
    if (!schema) return res.json(null);

    const conn = req.uid ? await SteamConnection.findOne({ userId: req.uid }).select('steamId') : null;
    const mine = conn?.steamId
      ? await SteamGame.findOne({ userId: req.uid, appId }).select('unlocks')
      : null;

    res.json({
      appId,
      connected: Boolean(conn?.steamId),
      played: Boolean(mine),
      ...mergeAchievements(schema, mine?.unlocks ?? []),
    });
  } catch (err) {
    console.error(`Achievements for game ${req.params.rawgId} failed:`, err.message);
    res.status(502).json({ error: 'Could not load achievements' });
  }
});

export default router;
