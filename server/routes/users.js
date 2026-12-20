import { Router } from 'express';
import User from '../models/User.js';
import Follow from '../models/Follow.js';
import { authUnless } from '../middleware/auth.js';
import Completion from '../models/Completion.js';
import mongoose from 'mongoose';
import { notify, unnotify } from '../lib/notify.js';
import { deleteAccount } from '../lib/deleteAccount.js';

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
router.use(authUnless((req) => req.method === 'GET' && req.path !== '/me' && !req.path.startsWith('/me/')));

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Turn a list of uids into the people the viewer sees, keeping the order given
async function describePeople(viewerUid, uids) {
  const byUid = await peopleByUid(viewerUid, uids);
  return uids.map((uid) => byUid.get(uid)).filter(Boolean);
}

// The same, as a uid -> person lookup. Deleted accounts are simply missing.
async function peopleByUid(viewerUid, uids) {
  if (uids.length === 0) return new Map();

  const [users, mine] = await Promise.all([
    User.find({ uid: { $in: uids } }),
    viewerUid ? Follow.find({ followerId: viewerUid, followingId: { $in: uids } }) : [],
  ]);

  const followed = new Set(mine.map((f) => f.followingId));
  return new Map(
    users.map((u) => [
      u.uid,
      {
        username: u.username,
        displayName: u.displayName,
        bio: u.bio,
        isMe: u.uid === viewerUid,
        isFollowing: followed.has(u.uid),
      },
    ])
  );
}

// GET /api/users/me: my profile, or 404 if I haven't picked a username yet
router.get('/me', async (req, res) => {
  const user = await User.findOne({ uid: req.uid });
  if (!user) return res.status(404).json({ error: 'No profile yet' });
  res.json({ username: user.username, displayName: user.displayName, bio: user.bio });
});

const SUGGESTIONS = 10;

// Names people go by in a suggestion's reason, like "@sam"
const handle = (u) => '@' + u.username;

function joinNames(names, total) {
  if (total <= 1) return names[0];
  if (total === 2) return `${names[0]} and ${names[1]}`;
  return `${names[0]} and ${total - 1} others`;
}

// People followed by the people I follow, most shared connections first
async function friendsOfFriends(uid, following, exclude) {
  if (following.length === 0) return [];

  const rows = await Follow.aggregate([
    { $match: { followerId: { $in: following }, followingId: { $nin: [...exclude] } } },
    { $group: { _id: '$followingId', via: { $push: '$followerId' }, count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $limit: SUGGESTIONS },
  ]);
  if (rows.length === 0) return [];

  const viaIds = [...new Set(rows.flatMap((r) => r.via.slice(0, 2)))];
  const viaUsers = await User.find({ uid: { $in: viaIds } });
  const viaName = new Map(viaUsers.map((u) => [u.uid, handle(u)]));

  const people = await peopleByUid(uid, rows.map((r) => r._id));

  return rows
    .map((r) => {
      const person = people.get(r._id);
      if (!person) return null;
      const names = r.via.map((id) => viaName.get(id)).filter(Boolean);
      return { uid: r._id, person: { ...person, reason: `Followed by ${joinNames(names, r.count)}` } };
    })
    .filter(Boolean);
}

// People who finished a lot of the same things, and rated them about the same
async function similarTaste(uid, exclude) {
  const mine = await Completion.find(
    { userId: uid, status: { $ne: 'want' }, externalId: { $type: 'string' } },
    { mediaType: 1, externalId: 1, rating: 1, title: 1 }
  ).lean();
  if (mine.length === 0) return [];

  const myEntry = new Map(mine.map((c) => [`${c.mediaType}:${c.externalId}`, c]));
  const theirs = await Completion.find(
    {
      externalId: { $in: [...new Set(mine.map((c) => c.externalId))] },
      status: { $ne: 'want' },
      userId: { $nin: [...exclude] },
    },
    { userId: 1, mediaType: 1, externalId: 1, rating: 1 }
  )
    .limit(50000)
    .lean();

  const tally = new Map();
  for (const c of theirs) {
    const own = myEntry.get(`${c.mediaType}:${c.externalId}`);
    if (!own) continue; // same id, different kind of thing
    const t = tally.get(c.userId) ?? { shared: 0, diffs: [], titles: [] };
    t.shared++;
    if (own.rating && c.rating) {
      t.diffs.push(Math.abs(own.rating - c.rating));
      // Titles you both loved make the best example
      if (own.rating >= 4 && c.rating >= 4 && t.titles.length < 2) t.titles.push(own.title);
    }
    tally.set(c.userId, t);
  }

  // Overlap matters most; ratings that agree (out of a 4.5 star spread) count it up to double
  const scored = [...tally.entries()]
    .filter(([, t]) => t.shared >= 2)
    .map(([id, t]) => {
      const agreement =
        t.diffs.length >= 3 ? 1 - t.diffs.reduce((a, b) => a + b, 0) / t.diffs.length / 4.5 : 0.5;
      return { id, t, score: t.shared * (1 + agreement) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, SUGGESTIONS);
  if (scored.length === 0) return [];

  const people = await peopleByUid(uid, scored.map((s) => s.id));
  return scored
    .filter(({ id }) => people.has(id))
    .map(({ id, t }) => {
      const loved = t.titles.length ? ` · you both loved ${t.titles.join(' and ')}` : '';
      return { ...people.get(id), reason: `${t.shared} in common${loved}` };
    });
}

// GET /api/users/me/people: who I follow, plus people I might want to
router.get('/me/people', async (req, res) => {
  const follows = await Follow.find({ followerId: req.uid }).sort({ createdAt: -1 }).limit(200);
  const followingIds = follows.map((f) => f.followingId);
  const exclude = new Set([req.uid, ...followingIds]);

  const [following, mayKnow] = await Promise.all([
    describePeople(req.uid, followingIds),
    friendsOfFriends(req.uid, followingIds, exclude),
  ]);

  // Someone already suggested as a friend of a friend isn't repeated below
  for (const m of mayKnow) exclude.add(m.uid);
  const similar = await similarTaste(req.uid, exclude);

  res.json({ following, mayKnow: mayKnow.map((m) => m.person), similar });
});

// DELETE /api/users/me with { confirm: 'myusername' }: delete my account and everything in it.
// Typing the username is required, so a stray request can't wipe an account.
router.delete('/me', async (req, res) => {
  const user = await User.findOne({ uid: req.uid });
  const typed = String(req.body?.confirm ?? '').trim().toLowerCase().replace(/^@/, '');

  if (user && typed !== user.username) {
    return res.status(400).json({ error: 'Type your username exactly to confirm.' });
  }

  try {
    await deleteAccount(req.uid);
    res.status(204).end();
  } catch (err) {
    console.error('Account deletion failed:', err.message);
    res.status(500).json({ error: 'Something went wrong deleting your account. Please try again.' });
  }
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
    ...(req.uid ? { uid: { $ne: req.uid } } : {}),
  })
    .sort({ username: 1 })
    .limit(10);

  const follows = req.uid
    ? await Follow.find({ followerId: req.uid, followingId: { $in: users.map((u) => u.uid) } })
    : [];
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
    req.uid ? Follow.exists({ followerId: req.uid, followingId: user.uid }) : null,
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
  await notify({ userId: target.uid, actorId: req.uid, type: 'follow' });
  res.status(204).end();
});

// DELETE /api/users/:username/follow
router.delete('/:username/follow', async (req, res) => {
  const target = await User.findOne({ username: req.params.username.toLowerCase() });
  if (!target) return res.status(404).json({ error: 'User not found' });

  await Follow.deleteOne({ followerId: req.uid, followingId: target.uid });
  await unnotify({ userId: target.uid, actorId: req.uid, type: 'follow' });
  res.status(204).end();
});

export default router;