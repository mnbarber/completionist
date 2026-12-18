import { Router } from 'express';
import mongoose from 'mongoose';
import Completion from '../models/Completion.js';
import EpisodeLog from '../models/EpisodeLog.js';
import Follow from '../models/Follow.js';
import User from '../models/User.js';
import Watch from '../models/Watch.js';
import { requireAuth } from '../middleware/auth.js';
import { cached } from '../lib/cache.js';

const router = Router();
// Popular is public, so people who aren't signed in can see what's on the site
router.get('/popular', popular);

router.use(requireAuth);

const DAY = 24 * 60 * 60 * 1000;
const POPULAR_SIZE = 24;
const MIN_POPULAR = 6; // fewer than this in a month, and we look back further

// GET /api/feed: recent completions from people I follow
router.get('/', async (req, res) => {
  const follows = await Follow.find({ followerId: req.uid });
  const followingIds = follows.map((f) => f.followingId);
  if (followingIds.length === 0) return res.json([]);

  const completions = await Completion.find({
      userId: { $in: followingIds },
      status: 'done',
    })
    .sort({ createdAt: -1 })
    .limit(30);

  const users = await User.find({ uid: { $in: followingIds } });
  const nameByUid = new Map(users.map((u) => [u.uid, u.username]));

  res.json(
    completions.map((c) => ({ ...c.toJSON(), username: nameByUid.get(c.userId) }))
  );
});

// What everyone has been finishing (and watching episodes of) since a given day.
// Finish dates are used rather than when the log was made, so a big import of
// old history doesn't flood the list.
async function popularSince(days) {
  const since = new Date(Date.now() - days * DAY);
  const sinceDay = since.toISOString().slice(0, 10);

  const [watches, episodes] = await Promise.all([
    Watch.find({ finishedOn: { $gte: sinceDay } }).select('userId completionId finishedOn').lean(),
    EpisodeLog.aggregate([
      { $match: { watchedAt: { $gte: since } } },
      { $group: { _id: '$completionId', last: { $max: '$watchedAt' } } },
    ]),
  ]);

  // Who was active on each library entry, and when most recently
  const activity = new Map(); // completionId -> latest day
  for (const w of watches) {
    const prev = activity.get(w.completionId);
    if (!prev || w.finishedOn > prev) activity.set(w.completionId, w.finishedOn);
  }
  for (const e of episodes) {
    const day = e.last.toISOString().slice(0, 10);
    const prev = activity.get(e._id);
    if (!prev || day > prev) activity.set(e._id, day);
  }

  const ids = [...activity.keys()].filter((id) => mongoose.isValidObjectId(id));
  const entries = await Completion.find({ _id: { $in: ids }, externalId: { $type: 'string' } })
    .select('userId mediaType externalId title year creator posterUrl')
    .lean();

  // Many people's entries for the same title count together, once per person
  const byTitle = new Map();
  for (const entry of entries) {
    const key = `${entry.mediaType}:${entry.externalId}`;
    const item = byTitle.get(key) ?? {
      mediaType: entry.mediaType,
      externalId: entry.externalId,
      title: entry.title,
      year: entry.year ?? null,
      creator: entry.creator ?? null,
      posterUrl: entry.posterUrl ?? null,
      users: new Set(),
      latest: '',
    };
    item.users.add(entry.userId);
    const day = activity.get(String(entry._id)) ?? '';
    if (day > item.latest) item.latest = day;
    if (!item.posterUrl && entry.posterUrl) item.posterUrl = entry.posterUrl;
    byTitle.set(key, item);
  }

  return [...byTitle.values()]
    .sort((a, b) => b.users.size - a.users.size || b.latest.localeCompare(a.latest))
    .slice(0, POPULAR_SIZE)
    .map(({ users, latest, ...item }) => ({ ...item, people: users.size }));
}

// GET /api/feed/popular: what people on Completionist have been finishing lately
async function popular(req, res) {
  try {
    const items = await cached(
      'feed:popular',
      async () => {
        const month = await popularSince(30);
        return month.length >= MIN_POPULAR ? month : popularSince(365);
      },
      10 * 60 * 1000
    );
    res.json(items);
  } catch (err) {
    console.error('Popular feed failed:', err.message);
    res.status(500).json({ error: 'Could not load what is popular.' });
  }
}

export default router;
