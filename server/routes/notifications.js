import { Router } from 'express';
import Notification from '../models/Notification.js';
import Review from '../models/Review.js';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const MAX = 50;

// GET /api/notifications/unread: just the count, for the bell's badge
router.get('/unread', async (req, res) => {
  const count = await Notification.countDocuments({ userId: req.uid, read: false });
  res.json({ count });
});

// GET /api/notifications: the latest, newest first, with names and titles filled in
router.get('/', async (req, res) => {
  const items = await Notification.find({ userId: req.uid }).sort({ updatedAt: -1 }).limit(MAX);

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

  const unread = await Notification.countDocuments({ userId: req.uid, read: false });
  res.json({ items: described, unread });
});

// POST /api/notifications/read: mark everything as seen
router.post('/read', async (req, res) => {
  await Notification.updateMany(
    { userId: req.uid, read: false },
    { $set: { read: true } },
    { timestamps: false } // keep the order they happened in
  );
  res.status(204).end();
});

export default router;
