import { Router } from 'express';
import mongoose from 'mongoose';
import List from '../models/List.js';
import Follow from '../models/Follow.js';
import User from '../models/User.js';
import { authUnless, readsArePublic } from '../middleware/auth.js';

const router = Router();
router.use(authUnless(readsArePublic));

const TYPES = ['movie', 'tv', 'book', 'game'];
const MAX_LISTS = 100;
const MAX_ITEMS = 200;
const PAGE = 30;

// ---------- helpers ----------

function cleanFields(body, { partial }) {
  const out = {};
  if (!partial || body.title !== undefined) {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (title.length < 1 || title.length > 80) return { error: 'A title needs 1 to 80 characters.' };
    out.title = title;
  }
  if (body.description !== undefined) {
    if (typeof body.description !== 'string' || body.description.length > 500) {
      return { error: 'Descriptions can be up to 500 characters.' };
    }
    out.description = body.description.trim();
  }
  if (body.visibility !== undefined) {
    if (!['public', 'private'].includes(body.visibility)) {
      return { error: 'Visibility must be public or private.' };
    }
    out.visibility = body.visibility;
  }
  if (body.ranked !== undefined) out.ranked = body.ranked === true;
  return { values: out };
}

function cleanItem(raw) {
  if (!TYPES.includes(raw?.mediaType)) return null;
  const externalId = typeof raw.externalId === 'string' ? raw.externalId.trim() : '';
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!externalId || externalId.length > 200 || !title || title.length > 300) return null;

  const posterUrl =
    typeof raw.posterUrl === 'string' && /^https?:\/\//.test(raw.posterUrl) && raw.posterUrl.length <= 500
      ? raw.posterUrl
      : undefined;

  return {
    mediaType: raw.mediaType,
    externalId,
    title,
    year: Number.isInteger(raw.year) ? raw.year : undefined,
    posterUrl,
    creator: typeof raw.creator === 'string' ? raw.creator.slice(0, 200) : undefined,
  };
}

const sameItem = (a, b) => a.mediaType === b.mediaType && a.externalId === b.externalId;

function toItem(i) {
  return {
    mediaType: i.mediaType,
    externalId: i.externalId,
    title: i.title,
    year: i.year ?? null,
    posterUrl: i.posterUrl ?? null,
    creator: i.creator ?? null,
  };
}

// Turns list documents into the small objects the client shows
async function summarize(lists, viewerUid, contains) {
  const uids = [...new Set(lists.map((l) => l.userId))];
  const users = await User.find({ uid: { $in: uids } });
  const byUid = new Map(users.map((u) => [u.uid, u]));

  return lists
    .filter((l) => byUid.has(l.userId))
    .map((l) => {
      const u = byUid.get(l.userId);
      return {
        id: l.id,
        title: l.title,
        description: l.description,
        visibility: l.visibility,
        ranked: l.ranked,
        itemCount: l.items.length,
        previews: l.items.slice(0, 4).map((i) => i.posterUrl).filter(Boolean),
        author: { username: u.username, displayName: u.displayName },
        likeCount: l.likeCount,
        likedByMe: l.likedBy.includes(viewerUid),
        isMine: l.userId === viewerUid,
        updatedAt: l.updatedAt,
        ...(contains ? { contains: l.items.some((i) => sameItem(i, contains)) } : {}),
      };
    });
}

// A private list is invisible to everyone except its owner
async function findVisible(id, uid) {
  if (!mongoose.isValidObjectId(id)) return null;
  const list = await List.findById(id);
  if (!list) return null;
  return list.visibility === 'public' || list.userId === uid ? list : null;
}

async function findMine(id, uid) {
  if (!mongoose.isValidObjectId(id)) return null;
  return List.findOne({ _id: id, userId: uid });
}

// ---------- browse ----------

router.get('/', async (req, res) => {
  const scope = ['discover', 'following', 'mine'].includes(req.query.scope) ? req.query.scope : 'discover';
  const sort = req.query.sort === 'newest' ? 'newest' : 'popular';

  // Guests can browse public lists, but have none of their own and follow no one
  if (!req.uid && scope !== 'discover') {
    return scope === 'mine' ? res.status(401).json({ error: 'Log in to see your lists.' }) : res.json([]);
  }

  let filter;
  if (scope === 'mine') {
    filter = { userId: req.uid };
  } else {
    filter = { visibility: 'public', 'items.0': { $exists: true } };
    if (scope === 'discover') {
      if (req.uid) filter.userId = { $ne: req.uid };
    } else {
      const follows = await Follow.find({ followerId: req.uid });
      filter.userId = { $in: follows.map((f) => f.followingId) };
    }
  }

  const order =
    scope === 'mine'
      ? { updatedAt: -1 }
      : sort === 'newest'
        ? { createdAt: -1 }
        : { likeCount: -1, updatedAt: -1 };

  const lists = await List.find(filter).sort(order).limit(PAGE);

  // Optional: flag which of MY lists already hold a given title
  let contains = null;
  if (scope === 'mine' && TYPES.includes(req.query.mediaType) && typeof req.query.externalId === 'string') {
    contains = { mediaType: req.query.mediaType, externalId: req.query.externalId };
  }

  res.json(await summarize(lists, req.uid, contains));
});

// ---------- one list ----------

router.get('/:id', async (req, res) => {
  const list = await findVisible(req.params.id, req.uid);
  if (!list) return res.status(404).json({ error: 'List not found.' });
  const [summary] = await summarize([list], req.uid);
  if (!summary) return res.status(404).json({ error: 'List not found.' });
  res.json({ ...summary, items: list.items.map(toItem) });
});

router.post('/', async (req, res) => {
  const { values, error } = cleanFields(req.body ?? {}, { partial: false });
  if (error) return res.status(400).json({ error });

  if ((await List.countDocuments({ userId: req.uid })) >= MAX_LISTS) {
    return res.status(400).json({ error: `You can have up to ${MAX_LISTS} lists.` });
  }

  const list = await List.create({ userId: req.uid, ...values });
  const [summary] = await summarize([list], req.uid);
  res.status(201).json(summary);
});

router.patch('/:id', async (req, res) => {
  const list = await findMine(req.params.id, req.uid);
  if (!list) return res.status(404).json({ error: 'List not found.' });

  const { values, error } = cleanFields(req.body ?? {}, { partial: true });
  if (error) return res.status(400).json({ error });

  Object.assign(list, values);
  await list.save();
  const [summary] = await summarize([list], req.uid);
  res.json(summary);
});

router.delete('/:id', async (req, res) => {
  const list = await findMine(req.params.id, req.uid);
  if (!list) return res.status(404).json({ error: 'List not found.' });
  await list.deleteOne();
  res.status(204).end();
});

// ---------- items ----------

router.post('/:id/items', async (req, res) => {
  const list = await findMine(req.params.id, req.uid);
  if (!list) return res.status(404).json({ error: 'List not found.' });

  const item = cleanItem(req.body);
  if (!item) return res.status(400).json({ error: 'That item is not valid.' });
  if (list.items.some((i) => sameItem(i, item))) {
    return res.status(409).json({ error: 'That is already on this list.' });
  }
  if (list.items.length >= MAX_ITEMS) {
    return res.status(400).json({ error: `A list can hold up to ${MAX_ITEMS} items.` });
  }

  list.items.push(item);
  await list.save();
  res.status(201).json({ itemCount: list.items.length });
});

// externalId can contain slashes, so it travels in the query string
router.delete('/:id/items', async (req, res) => {
  const list = await findMine(req.params.id, req.uid);
  if (!list) return res.status(404).json({ error: 'List not found.' });

  const target = { mediaType: req.query.mediaType, externalId: req.query.externalId };
  list.items = list.items.filter((i) => !sameItem(i, target));
  await list.save();
  res.status(204).end();
});

// New order for the whole list. Items left out of "keys" are not kept.
router.put('/:id/order', async (req, res) => {
  const list = await findMine(req.params.id, req.uid);
  if (!list) return res.status(404).json({ error: 'List not found.' });

  const keys = Array.isArray(req.body?.keys) ? req.body.keys : [];
  const byKey = new Map(list.items.map((i) => [`${i.mediaType}:${i.externalId}`, i]));
  const next = [];
  for (const key of keys) {
    const item = byKey.get(key);
    if (item) {
      next.push(item);
      byKey.delete(key);
    }
  }
  list.items = next;
  await list.save();
  res.status(204).end();
});

// ---------- likes ----------

router.post('/:id/like', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'List not found.' });
  const list = await List.findOneAndUpdate(
    { _id: req.params.id, visibility: 'public', userId: { $ne: req.uid }, likedBy: { $ne: req.uid } },
    { $addToSet: { likedBy: req.uid }, $inc: { likeCount: 1 } },
    { new: true }
  );
  if (list) return res.json({ likeCount: list.likeCount, likedByMe: true });

  const existing = await findVisible(req.params.id, req.uid);
  if (!existing) return res.status(404).json({ error: 'List not found.' });
  res.json({ likeCount: existing.likeCount, likedByMe: existing.likedBy.includes(req.uid) });
});

router.delete('/:id/like', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'List not found.' });
  const list = await List.findOneAndUpdate(
    { _id: req.params.id, likedBy: req.uid },
    { $pull: { likedBy: req.uid }, $inc: { likeCount: -1 } },
    { new: true }
  );
  if (list) return res.json({ likeCount: list.likeCount, likedByMe: false });

  const existing = await findVisible(req.params.id, req.uid);
  if (!existing) return res.status(404).json({ error: 'List not found.' });
  res.json({ likeCount: existing.likeCount, likedByMe: false });
});

export default router;