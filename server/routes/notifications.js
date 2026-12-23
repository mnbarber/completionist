import { Router } from 'express';
import Notification from '../models/Notification.js';
import Review from '../models/Review.js';
import User from '../models/User.js';
import ReleaseAlert from '../models/ReleaseAlert.js';
import { maybeCheckReleases, alertSettings, visibleAlerts, ALERT_KINDS } from '../lib/releases.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const MAX = 50;

// The release alerts someone hasn't turned off
const releaseFilter = async (uid) =>
  visibleAlerts(uid, alertSettings(await User.findOne({ uid }, { releaseAlerts: 1 }).lean()));

const unreadCount = async (uid) => {
  const [people, releases] = await Promise.all([
    Notification.countDocuments({ userId: uid, read: false }),
    releaseFilter(uid).then((f) => ReleaseAlert.countDocuments({ ...f, read: false })),
  ]);
  return people + releases;
};

const outFirst = (n) => (n.release?.phase === 'out' ? 0 : 1);

// A release alert as the bell shows it
const describeRelease = (a) => ({
  id: a.id,
  type: 'release',
  read: a.read,
  at: a.createdAt,
  release: {
    kind: a.kind,
    phase: a.phase,
    reason: a.reason,
    mediaType: a.mediaType,
    externalId: a.externalId,
    url: a.url,
    title: a.title,
    detail: a.detail,
    posterUrl: a.posterUrl,
    releaseOn: a.releaseOn,
  },
});

// GET /api/notifications/unread: just the count, for the bell's badge.
// The bell asks every minute while you're here, so it's also when new releases get looked for.
router.get('/unread', async (req, res) => {
  maybeCheckReleases(req.uid).catch((err) => console.error('Release check failed:', err.message));
  res.json({ count: await unreadCount(req.uid) });
});

// GET /api/notifications: the latest, newest first, with names and titles filled in
router.get('/', async (req, res) => {
  const [items, releases] = await Promise.all([
    Notification.find({ userId: req.uid }).sort({ updatedAt: -1 }).limit(MAX),
    releaseFilter(req.uid).then((f) => ReleaseAlert.find(f).sort({ createdAt: -1 }).limit(MAX)),
  ]);

  const actorIds = [...new Set(items.map((n) => n.actorId))];
  const reviewIds = [...new Set(items.map((n) => n.reviewId).filter(Boolean))];
  const [actors, reviews] = await Promise.all([
    User.find({ uid: { $in: actorIds } }),
    Review.find({ _id: { $in: reviewIds } }, { mediaType: 1, externalId: 1, title: 1 }),
  ]);
  const actorBy = new Map(actors.map((u) => [u.uid, u]));
  const reviewBy = new Map(reviews.map((r) => [r.id, r]));

  const described = items
    .map((n) => {
      const actor = actorBy.get(n.actorId);
      if (!actor) return null; // their account is gone
      const review = n.reviewId ? reviewBy.get(n.reviewId) : null;
      if (n.reviewId && !review) return null; // the review was deleted
      return {
        id: n.id,
        type: n.type,
        read: n.read,
        at: n.updatedAt,
        actor: { username: actor.username, displayName: actor.displayName },
        reactionKey: n.reactionKey,
        review: review
          ? { mediaType: review.mediaType, externalId: review.externalId, title: review.title }
          : null,
      };
    })
    .filter(Boolean);

  // People and releases together, newest first
  const all = [...described, ...releases.map(describeRelease)]
    // Ones that arrived together: "out now" before "coming soon"
    .sort((a, b) => new Date(b.at) - new Date(a.at) || outFirst(a) - outFirst(b))
    .slice(0, MAX);

  res.json({ items: all, unread: await unreadCount(req.uid) });
});

// GET /api/notifications/settings: which release alerts are on
router.get('/settings', async (req, res) => {
  const user = await User.findOne({ uid: req.uid }, { releaseAlerts: 1 }).lean();
  if (!user) return res.status(404).json({ error: 'No profile yet' });
  res.json(alertSettings(user));
});

// PATCH /api/notifications/settings with any of { seasons, authors, series, wants }: true or false
router.patch('/settings', async (req, res) => {
  const changes = {};
  for (const [key, value] of Object.entries(req.body ?? {})) {
    if (!ALERT_KINDS.includes(key) || typeof value !== 'boolean') {
      return res.status(400).json({ error: 'Each setting must be one of the alert kinds, set to true or false.' });
    }
    changes[`releaseAlerts.${key}`] = value;
  }
  const user = await User.findOneAndUpdate({ uid: req.uid }, { $set: changes }, { returnDocument: 'after', projection: { releaseAlerts: 1 } }).lean();
  if (!user) return res.status(404).json({ error: 'No profile yet' });
  res.json(alertSettings(user));
});

// POST /api/notifications/read: mark everything as seen
router.post('/read', async (req, res) => {
  await Promise.all([
    Notification.updateMany(
      { userId: req.uid, read: false },
      { $set: { read: true } },
      { timestamps: false } // keep the order they happened in
    ),
    ReleaseAlert.updateMany({ userId: req.uid, read: false }, { $set: { read: true } }, { timestamps: false }),
  ]);
  res.status(204).end();
});

export default router;
