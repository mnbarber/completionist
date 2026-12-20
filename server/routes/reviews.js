import { Router } from 'express';
import mongoose from 'mongoose';
import Review from '../models/Review.js';
import Completion from '../models/Completion.js';
import Follow from '../models/Follow.js';
import User from '../models/User.js';
import Watch from '../models/Watch.js';
import { authUnless, readsArePublic } from '../middleware/auth.js';
import { notify, unnotify } from '../lib/notify.js';
import { ID_FORMAT, toExternalId } from '../lib/ids.js';

const router = Router();
router.use(authUnless(readsArePublic));

const MAX_REVIEWS = 30;

// The emoji people can react with, by name. The client maps names to the emoji themselves.
export const REACTIONS = ['love', 'laugh', 'wow', 'sad', 'fire', 'clap', 'think', 'eyes', 'pregnant'];

// Counts for each emoji used, in the palette's order, and whether the viewer picked it
function summarize(reactions, viewerUid) {
  return REACTIONS.map((key) => {
    const mine = reactions.filter((r) => r.key === key);
    return { key, count: mine.length, mine: mine.some((r) => r.userId === viewerUid) };
  }).filter((r) => r.count > 0);
}

async function checkReaction(req, res) {
  if (!mongoose.isValidObjectId(req.params.reviewId)) {
    res.status(404).json({ error: 'Not found' });
    return false;
  }
  if (!REACTIONS.includes(req.params.key)) {
    res.status(400).json({ error: "That isn't one of the reactions." });
    return false;
  }
  return true;
}

// The like and react routes come first, because "like" would otherwise be read as a media type below

// POST /api/reviews/like/:reviewId
router.post('/like/:reviewId', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.reviewId)) {
    return res.status(404).json({ error: 'Not found' });
  }

  // One atomic step: only add the like if it isn't there yet, and count it in the same write
  const review = await Review.findOneAndUpdate(
    { _id: req.params.reviewId, userId: { $ne: req.uid }, likedBy: { $ne: req.uid } },
    { $addToSet: { likedBy: req.uid }, $inc: { likeCount: 1 } },
    { new: true }
  );
  if (review) {
    await notify({ userId: review.userId, actorId: req.uid, type: 'like', reviewId: review.id });
    return res.json({ likeCount: review.likeCount, likedByMe: true });
  }

  // No change was made: it doesn't exist, it's yours, or you already liked it
  const existing = await Review.findById(req.params.reviewId);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  if (existing.userId === req.uid) {
    return res.status(400).json({ error: "You can't like your own review." });
  }
  res.json({ likeCount: existing.likeCount, likedByMe: true });
});

// DELETE /api/reviews/like/:reviewId
router.delete('/like/:reviewId', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.reviewId)) {
    return res.status(404).json({ error: 'Not found' });
  }

  const review = await Review.findOneAndUpdate(
    { _id: req.params.reviewId, likedBy: req.uid },
    { $pull: { likedBy: req.uid }, $inc: { likeCount: -1 } },
    { new: true }
  );
  if (review) {
    await unnotify({ userId: review.userId, actorId: req.uid, type: 'like', reviewId: review.id });
    return res.json({ likeCount: review.likeCount, likedByMe: false });
  }

  const existing = await Review.findById(req.params.reviewId);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  res.json({ likeCount: existing.likeCount, likedByMe: false });
});

// POST /api/reviews/react/:reviewId/:key: add an emoji reaction
router.post('/react/:reviewId/:key', async (req, res) => {
  if (!(await checkReaction(req, res))) return;
  const { reviewId, key } = req.params;

  // Only adds it if this person hasn't already used this emoji here, in one write
  const review = await Review.findOneAndUpdate(
    {
      _id: reviewId,
      userId: { $ne: req.uid },
      reactions: { $not: { $elemMatch: { key, userId: req.uid } } },
    },
    { $push: { reactions: { key, userId: req.uid } } },
    { new: true }
  );
  if (review) {
    await notify({ userId: review.userId, actorId: req.uid, type: 'reaction', reviewId, reactionKey: key });
    return res.json({ reactions: summarize(review.reactions, req.uid) });
  }

  const existing = await Review.findById(reviewId);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  if (existing.userId === req.uid) {
    return res.status(400).json({ error: "You can't react to your own review." });
  }
  res.json({ reactions: summarize(existing.reactions, req.uid) });
});

// DELETE /api/reviews/react/:reviewId/:key: take your reaction back
router.delete('/react/:reviewId/:key', async (req, res) => {
  if (!(await checkReaction(req, res))) return;
  const { reviewId, key } = req.params;

  const review = await Review.findOneAndUpdate(
    { _id: reviewId },
    { $pull: { reactions: { key, userId: req.uid } } },
    { new: true }
  );
  if (!review) return res.status(404).json({ error: 'Not found' });
  await unnotify({ userId: review.userId, actorId: req.uid, type: 'reaction', reviewId, reactionKey: key });
  res.json({ reactions: summarize(review.reactions, req.uid) });
});

// Attach each author's name, and the rating, date, and repeat flag of the log it belongs to
async function describe(reviews, viewerUid) {
  const uids = [...new Set(reviews.map((r) => r.userId))];
  const [users, watches] = await Promise.all([
    User.find({ uid: { $in: uids } }),
    Watch.find({ _id: { $in: reviews.map((r) => r.watchId) } }),
  ]);

  const userByUid = new Map(users.map((u) => [u.uid, u]));
  const watchById = new Map(watches.map((w) => [w.id, w]));

  return reviews
    .filter((r) => userByUid.has(r.userId))
    .map((r) => {
      const u = userByUid.get(r.userId);
      const w = watchById.get(r.watchId);
      return {
        id: r.id,
        watchId: r.watchId,
        text: r.text,
        spoiler: r.spoiler,
        createdAt: r.createdAt,
        likeCount: r.likeCount,
        likedByMe: r.likedBy.includes(viewerUid),
        reactions: summarize(r.reactions ?? [], viewerUid),
        isMine: r.userId === viewerUid,
        author: { username: u.username, displayName: u.displayName },
        rating: w?.rating,
        watchedOn: w?.finishedOn,
        rewatch: w?.rewatch ?? false,
      };
    });
}

// GET /api/reviews/entry/:completionId: every review on one person's library entry,
// newest first, for opening a friend's review from the feed.
// Comes before the route below, which would otherwise read "entry" as a media type.
router.get('/entry/:completionId', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.completionId)) {
    return res.status(404).json({ error: 'Not found' });
  }
  const reviews = await Review.find({ completionId: req.params.completionId }).sort({ createdAt: -1 });
  res.json(await describe(reviews, req.uid));
});

// GET /api/reviews/movie/603?sort=popular|newest|following
router.get('/:type/:id', async (req, res) => {
  const { type, id } = req.params;
  if (!Object.hasOwn(ID_FORMAT, type) || !ID_FORMAT[type].test(id)) {
    return res.status(400).json({ error: 'Unknown item' });
  }
  const externalId = toExternalId(type, id);

  const sort = ['popular', 'newest', 'following'].includes(req.query.sort)
    ? req.query.sort
    : 'popular';

  // Other people's reviews. Yours are returned separately so they always show at the top.
  const filter = { mediaType: type, externalId };
  if (req.uid) filter.userId = { $ne: req.uid };
  if (sort === 'following' && !req.uid) {
    return res.json({ reviews: [], mine: [], canReview: false });
  }
  if (sort === 'following') {
    const follows = await Follow.find({ followerId: req.uid });
    filter.userId = { $in: follows.map((f) => f.followingId) };
  }
  const order = sort === 'newest' ? { createdAt: -1 } : { likeCount: -1, createdAt: -1 };

  const [others, mine, finished] = await Promise.all([
    Review.find(filter).sort(order).limit(MAX_REVIEWS),
    req.uid ? Review.find({ userId: req.uid, mediaType: type, externalId }).sort({ createdAt: -1 }) : [],
    req.uid ? Completion.exists({ userId: req.uid, mediaType: type, externalId, status: 'done' }) : null,
  ]);

  const [reviews, mineList] = await Promise.all([
    describe(others, req.uid),
    describe(mine, req.uid),
  ]);

  res.json({ reviews, mine: mineList, canReview: Boolean(finished) });
});

export default router;