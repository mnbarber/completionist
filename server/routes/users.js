import { Router } from 'express';
import User from '../models/User.js';
import Follow from '../models/Follow.js';
import { requireAuth } from '../middleware/auth.js';
import Completion from '../models/Completion.js';
import mongoose from 'mongoose';

const MAX_FAVORITES = 5;

// A person's favorites, in the order they chose. Entries deleted since then are left out.
async function favoritesOf(user) {
  const ids = (user.favorites ?? []).filter((id) => mongoose.isValidObjectId(id));
  if (ids.length === 0) return [];
  const entries = await Completion.find({ _id: { $in: ids }, userId: user.uid });
  const byId = new Map(entries.map((e) => [e.id, e]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

const router = Router();
router.use(requireAuth);

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Turn a list of uids into the people the viewer sees, keeping the order given
async function describePeople(viewerUid, uids) {
  if (uids.length === 0) return [];

  const [users, mine] = await Promise.all([
    User.find({ uid: { $in: uids } }),
    Follow.find({ followerId: viewerUid, followingId: { $in: uids } }),
  ]);

  const byUid = new Map(users.map((u) => [u.uid, u]));
  const followed = new Set(mine.map((f) => f.followingId));

  return uids
    .map((uid) => byUid.get(uid))
    .filter(Boolean)
    .map((u) => ({
      username: u.username,
      displayName: u.displayName,
      bio: u.bio,
      isMe: u.uid === viewerUid,
      isFollowing: followed.has(u.uid),
    }));
}

// GET /api/users/me: my profile, or 404 if I haven't picked a username yet
router.get('/me', async (req, res) => {
  const user = await User.findOne({ uid: req.uid });
  if (!user) return res.status(404).json({ error: 'No profile yet' });
  res.json({ username: user.username, displayName: user.displayName, bio: user.bio });
});

// PATCH /api/users/me: edit my display name and bio
router.patch('/me', async (req, res) => {
  const displayName = String(req.body.displayName ?? '').trim();
  const bio = String(req.body.bio ?? '').trim();

  if (displayName.length > 40) {
    return res.status(400).json({ error: 'Display name must be 40 characters or fewer.' });
  }
  if (bio.length > 160) {
    return res.status(400).json({ error: 'Bio must be 160 characters or fewer.' });
  }

  const user = await User.findOneAndUpdate(
    { uid: req.uid },
    { displayName, bio },
    { new: true }
  );
  if (!user) return res.status(404).json({ error: 'No profile yet' });

  res.json({ username: user.username, displayName: user.displayName, bio: user.bio });
});

// PUT /api/users/me/favorites with { ids: [...] }: choose up to 5 favorites, in order
router.put('/me/favorites', async (req, res) => {
  const ids = req.body?.ids;
  const valid =
    Array.isArray(ids) &&
    ids.length <= MAX_FAVORITES &&
    ids.every((id) => typeof id === 'string' && mongoose.isValidObjectId(id)) &&
    new Set(ids).size === ids.length;
  if (!valid) {
    return res.status(400).json({ error: `Pick up to ${MAX_FAVORITES} different favorites.` });
  }

  // Only things in your own library that you've started or finished
  const owned = await Completion.countDocuments({
    _id: { $in: ids },
    userId: req.uid,
    status: { $in: ['current', 'done'] },
  });
  if (owned !== ids.length) {
    return res.status(400).json({ error: 'Favorites must come from things in your library.' });
  }

  const user = await User.findOneAndUpdate(
    { uid: req.uid },
    { $set: { favorites: ids } },
    { new: true }
  );
  if (!user) return res.status(404).json({ error: 'No profile yet' });
  res.json(await favoritesOf(user));
});

// POST /api/users/me: choose a username
router.post('/me', async (req, res) => {
  const username = String(req.body.username || '').trim().toLowerCase();
  if (!USERNAME_RE.test(username)) {
    return res.status(400).json({
      error: 'Username must be 3 to 20 characters: letters, numbers, or underscores.',
    });
  }

  try {
    const existing = await User.findOne({ uid: req.uid });
    if (existing) return res.status(409).json({ error: 'You already have a username.' });

    const user = await User.create({ uid: req.uid, username });
    res.status(201).json({ username: user.username });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'That username is taken.' });
    res.status(500).json({ error: 'Could not create profile.' });
  }
});

// GET /api/users/search?q=meg: find people by username prefix
router.get('/search', async (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  if (!q) return res.json([]);

  const users = await User.find({
    username: { $regex: '^' + escapeRegex(q) },
    uid: { $ne: req.uid },
  })
    .sort({ username: 1 })
    .limit(10);

  const follows = await Follow.find({
    followerId: req.uid,
    followingId: { $in: users.map((u) => u.uid) },
  });
  const followingIds = new Set(follows.map((f) => f.followingId));

  res.json(
    users.map((u) => ({
      username: u.username,
      displayName: u.displayName,
      bio: u.bio,
      isMe: false,
      isFollowing: followingIds.has(u.uid),
    }))
  );
});

// GET /api/users/:username/followers: who follows them, newest first
router.get('/:username/followers', async (req, res) => {
  const target = await User.findOne({ username: req.params.username.toLowerCase() });
  if (!target) return res.status(404).json({ error: 'User not found' });

  const follows = await Follow.find({ followingId: target.uid }).sort({ createdAt: -1 }).limit(200);
  res.json(await describePeople(req.uid, follows.map((f) => f.followerId)));
});

// GET /api/users/:username/following: who they follow, newest first
router.get('/:username/following', async (req, res) => {
  const target = await User.findOne({ username: req.params.username.toLowerCase() });
  if (!target) return res.status(404).json({ error: 'User not found' });

  const follows = await Follow.find({ followerId: target.uid }).sort({ createdAt: -1 }).limit(200);
  res.json(await describePeople(req.uid, follows.map((f) => f.followingId)));
});

// GET /api/users/:username: a public profile
router.get('/:username', async (req, res) => {
  const user = await User.findOne({ username: req.params.username.toLowerCase() });
  if (!user) return res.status(404).json({ error: 'User not found' });

  const [completions, followerCount, followingCount, followRecord, favorites] = await Promise.all([
    Completion.find({ userId: user.uid })
      .sort({ finishedOn: -1, createdAt: -1 })
      .limit(100),
    Follow.countDocuments({ followingId: user.uid }),
    Follow.countDocuments({ followerId: user.uid }),
    Follow.exists({ followerId: req.uid, followingId: user.uid }),
    favoritesOf(user),
  ]);

  res.json({
    username: user.username,
    displayName: user.displayName,
    bio: user.bio,
    isMe: user.uid === req.uid,
    isFollowing: Boolean(followRecord),
    followerCount,
    followingCount,
    favorites,
    completions,
  });
});

// POST /api/users/:username/follow
router.post('/:username/follow', async (req, res) => {
  const target = await User.findOne({ username: req.params.username.toLowerCase() });
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (target.uid === req.uid) return res.status(400).json({ error: "You can't follow yourself." });

  try {
    await Follow.create({ followerId: req.uid, followingId: target.uid });
  } catch (err) {
    // 11000 means "already following", which is fine
    if (err.code !== 11000) return res.status(500).json({ error: 'Could not follow.' });
  }
  res.status(204).end();
});

// DELETE /api/users/:username/follow
router.delete('/:username/follow', async (req, res) => {
  const target = await User.findOne({ username: req.params.username.toLowerCase() });
  if (!target) return res.status(404).json({ error: 'User not found' });

  await Follow.deleteOne({ followerId: req.uid, followingId: target.uid });
  res.status(204).end();
});

export default router;