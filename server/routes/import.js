import { Router } from 'express';
import Completion from '../models/Completion.js';
import { requireAuth } from '../middleware/auth.js';
import { tmdbGet } from '../lib/tmdb.js';
import { mapMovie, toYear } from '../lib/media.js';
import { bookByIsbn, bookByTitle } from '../lib/googleBooks.js';
import { isValidRating } from '../lib/rating.js';
import Watch from '../models/Watch.js';
import { addWatches } from '../lib/watches.js';
import Review from '../models/Review.js';

const router = Router();
router.use(requireAuth);

const DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/;
const IMPORT_ID = /^[\w-]{8,64}$/;
const MAX_ITEMS = 15;

function cleanWatch(raw) {
  return {
    rating: isValidRating(raw?.rating) ? raw.rating : undefined,
    finishedOn:
      typeof raw?.finishedOn === 'string' && DATE_FORMAT.test(raw.finishedOn)
        ? raw.finishedOn
        : undefined,
    rewatch: raw?.rewatch === true,
    review: typeof raw?.review === 'string' ? raw.review.trim().slice(0, 5000) : '',
    spoiler: false,
  };
}

function cleanItem(raw) {
  const mediaType = raw?.mediaType;
  const status = raw?.status;
  const title = typeof raw?.title === 'string' ? raw.title.trim().slice(0, 300) : '';

  if (!['movie', 'book'].includes(mediaType)) return null;
  if (!['want', 'current', 'done', 'dropped'].includes(status) || !title) return null;
  if (mediaType === 'movie' && status === 'current') return null;

  return {
    mediaType,
    status,
    title,
    year: Number.isInteger(raw.year) ? raw.year : null,
    author: typeof raw.author === 'string' ? raw.author.slice(0, 200) : '',
    isbn13: typeof raw.isbn13 === 'string' && /^\d{13}$/.test(raw.isbn13) ? raw.isbn13 : null,
    // Finished items carry one or more watches; Letterboxd diary entries become one each
    watches:
      status === 'done'
        ? (Array.isArray(raw.watches) && raw.watches.length > 0 ? raw.watches.slice(0, 50) : [{}]).map(
            cleanWatch
          )
        : [],
  };
}

async function matchMovie(item) {
  const search = async (withYear) => {
    const params = new URLSearchParams({ query: item.title, include_adult: 'false' });
    if (withYear && item.year) params.set('year', String(item.year));
    const data = await tmdbGet(`/search/movie?${params}`);
    return data.results ?? [];
  };

  let hit = (await search(true))[0];
  if (!hit && item.year) {
    // Letterboxd and TMDB sometimes disagree about the year by one
    hit = (await search(false)).find(
      (r) => Math.abs((toYear(r.release_date) ?? 0) - item.year) <= 1
    );
  }
  return hit ? mapMovie(hit) : null;
}

async function matchBook(item) {
  if (item.isbn13) {
    const byIsbn = await bookByIsbn(item.isbn13).catch(() => null);
    if (byIsbn) return byIsbn;
  }
  return bookByTitle(item.title, item.author);
}

async function importOne(uid, importId, raw) {
  const item = cleanItem(raw);
  if (!item) return { title: String(raw?.title ?? 'Unknown'), outcome: 'invalid' };

  let completion;
  try {
    const match = item.mediaType === 'movie' ? await matchMovie(item) : await matchBook(item);
    if (!match) return { title: item.title, outcome: 'unmatched' };

    const exists = await Completion.exists({
      userId: uid,
      mediaType: item.mediaType,
      externalId: match.externalId,
    });
    if (exists) return { title: item.title, outcome: 'duplicate' };

    completion = await Completion.create({
      userId: uid,
      importId,
      mediaType: item.mediaType,
      status: item.status,
      title: match.title,
      year: match.year ?? undefined,
      creator: match.creator ?? undefined,
      externalId: match.externalId,
      posterUrl: match.posterUrl ?? undefined,
    });
    if (item.status === 'done') await addWatches(completion, item.watches);

    return { title: item.title, outcome: 'added' };
  } catch (err) {
    // Don't leave an entry behind without its watches
    if (completion) await Completion.deleteOne({ _id: completion._id });
    if (err.code === 11000) return { title: item.title, outcome: 'duplicate' };
    console.error(`Import of "${item.title}" failed:`, err.message);
    return { title: item.title, outcome: 'error' };
  }
}

// Run fn over the items, a few at a time, so we stay friendly to the APIs we call
async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;

  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

// POST /api/import: one small batch of items
router.post('/', async (req, res) => {
  const { importId, items } = req.body;
  const valid =
    typeof importId === 'string' &&
    IMPORT_ID.test(importId) &&
    Array.isArray(items) &&
    items.length > 0 &&
    items.length <= MAX_ITEMS;
  if (!valid) return res.status(400).json({ error: 'Invalid import request.' });

  const results = await mapLimit(items, 3, (raw) => importOne(req.uid, importId, raw));
  res.json({ results });
});

router.delete('/:importId', async (req, res) => {
  if (!IMPORT_ID.test(req.params.importId)) {
    return res.status(400).json({ error: 'Invalid import id.' });
  }

  const filter = { userId: req.uid, importId: req.params.importId };
  const entries = await Completion.find(filter).select('_id');
    const ids = entries.map((e) => String(e._id));
  await Review.deleteMany({ userId: req.uid, completionId: { $in: ids } });
  await Watch.deleteMany({
    userId: req.uid,
    completionId: { $in: entries.map((e) => String(e._id)) },
  });
  const result = await Completion.deleteMany(filter);
  res.json({ deleted: result.deletedCount });
});

export default router;