import Completion from '../models/Completion.js';
import Watch from '../models/Watch.js';
import HardcoverBook from '../models/HardcoverBook.js';
import { hcQuery, toGoogle } from './hardcover.js';
import { addWatches, refreshSummary } from './watches.js';

const PAGE = 40;

// Hardcover's shelves: 1 Want to Read, 2 Currently Reading, 3 Read, 4 Paused,
// 5 Did Not Finish, 6 Ignored. Paused still counts as reading here, Did Not Finish is dropped,
// and Ignored is left alone.
const STATUS = { 1: 'want', 2: 'current', 3: 'done', 4: 'current', 5: 'dropped' };
const RANK = { want: 0, current: 1, dropped: 1.5, done: 2 };

export async function whoAmI(token) {
  const data = await hcQuery('{ me { id username } }', {}, token);
  // "me" is a list with one person in it
  const me = Array.isArray(data.me) ? data.me[0] : data.me;
  if (!me?.id) {
    const err = new Error('Hardcover did not say who this key belongs to');
    err.status = 401;
    throw err;
  }
  return me;
}

// One page of books on your shelves that changed after `since`, oldest change first
async function changedBooks(token, since, offset) {
  const data = await hcQuery(
    `query ($since: timestamptz!, $offset: Int!, $limit: Int!) {
      me {
        user_books(
          where: { updated_at: { _gt: $since }, status_id: { _in: [1, 2, 3, 4, 5] } }
          order_by: [{ updated_at: asc }, { id: asc }]
          limit: $limit
          offset: $offset
        ) {
          id
          status_id
          rating
          updated_at
          last_read_date
          edition { isbn_13 isbn_10 }
          book {
            id
            title
            image { url }
            contributions { author { name } }
            default_physical_edition { isbn_13 }
            default_ebook_edition { isbn_13 }
          }
          user_book_reads(order_by: { id: asc }) { id started_at finished_at }
        }
      }
    }`,
    { since, offset, limit: PAGE },
    token
  );
  const me = Array.isArray(data.me) ? data.me[0] : data.me;
  return me?.user_books ?? [];
}

// Hardcover allows any rating from 0.5 to 5; ours go in half stars
export function toRating(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.min(5, Math.max(0.5, Math.round(n * 2) / 2));
}

const normalTitle = (t) =>
  String(t ?? '')
    .toLowerCase()
    .split(/[:(]/)[0]
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

// A book you logged before connecting may be a different edition, so also look by title
async function findExisting(uid, match, hcTitle) {
  const byId = await Completion.findOne({ userId: uid, mediaType: 'book', externalId: match.externalId });
  if (byId) return byId;

  const wanted = new Set([normalTitle(match.title), normalTitle(hcTitle)]);
  const books = await Completion.find({ userId: uid, mediaType: 'book' }).select('title');
  const hit = books.find((b) => wanted.has(normalTitle(b.title)));
  return hit ? Completion.findById(hit._id) : null;
}

// Two dates describe the same finish if one is a less exact version of the other ("2025" vs "2025-03-02")
const sameFinish = (a, b) => Boolean(a && b && (a.startsWith(b) || b.startsWith(a)));

// Which Hardcover reads aren't here yet. Ones you already logged by hand are matched up, not repeated.
export function newReads(reads, existingWatches) {
  const unclaimed = [...existingWatches];
  const fresh = [];
  for (const read of reads) {
    const date = read.finished_at ?? null;
    let i = date ? unclaimed.findIndex((w) => sameFinish(w.finishedOn, date)) : -1;
    if (i < 0) i = unclaimed.findIndex((w) => !w.finishedOn);
    if (i >= 0) unclaimed.splice(i, 1);
    else fresh.push(read);
  }
  return fresh;
}

async function applyBook(uid, ub, ledger) {
  const target = STATUS[ub.status_id];
  const label = ub.book?.title ?? 'Unknown book';
  if (!target || !ub.book) return { outcome: 'skipped', label };

  // A book synced before and then deleted here stays deleted
  if (ledger?.completionId) {
    const stillHere = await Completion.findById(ledger.completionId);
    if (!stillHere) return { outcome: 'skipped', label, completionId: ledger.completionId };
  }

  // Prefer the ISBN of the edition you actually read
  const isbn = ub.edition?.isbn_13 ?? ub.edition?.isbn_10;
  const book = isbn
    ? { ...ub.book, id: `${ub.book.id}:${isbn}`, default_physical_edition: { isbn_13: isbn } }
    : ub.book;
  const match = await toGoogle(book);
  if (!match) return { outcome: 'unmatched', label };

  let entry = ledger?.completionId
    ? await Completion.findById(ledger.completionId)
    : await findExisting(uid, match, ub.book.title);

  let created = false;
  if (!entry) {
    try {
      entry = await Completion.create({
        userId: uid,
        mediaType: 'book',
        status: target,
        title: match.title,
        year: match.year ?? undefined,
        creator: match.creator ?? undefined,
        externalId: match.externalId,
        posterUrl: match.posterUrl ?? undefined,
      });
      created = true;
    } catch (err) {
      if (err.code !== 11000) throw err;
      entry = await Completion.findOne({ userId: uid, mediaType: 'book', externalId: match.externalId });
    }
  }

  const result = { outcome: 'synced', label, completionId: entry.id, created, moved: false, reads: 0 };

  // Only ever move forward: want -> reading -> dropped -> read. What you set here wins otherwise,
  // except that reading a dropped book again on Hardcover picks it back up.
  if (RANK[target] > RANK[entry.status] || (entry.status === 'dropped' && target === 'current')) {
    entry.status = target;
    entry.droppedOn = target === 'dropped' ? (ub.updated_at ?? '').slice(0, 10) || undefined : undefined;
    await entry.save();
    result.moved = !created;
  }

  if (target === 'done') {
    const done = new Set(ledger?.readIds ?? []);
    const finished = (ub.user_book_reads ?? []).filter((r) => r.finished_at && !done.has(r.id));
    const existing = await Watch.find({ completionId: entry.id }).select('finishedOn');
    const fresh = newReads(finished, existing);

    // Marked read with no dates at all: still one read, with whatever date Hardcover has
    if (existing.length === 0 && finished.length === 0 && !(ledger?.readIds?.length)) {
      fresh.push({ id: null, finished_at: ub.last_read_date ?? undefined });
    }

    if (fresh.length) {
      const rating = toRating(ub.rating);
      const drafts = fresh.map((r, i) => ({
        finishedOn: r.finished_at ?? undefined,
        rewatch: existing.length > 0 || i > 0,
        // The rating goes on your latest read, which is what the entry shows
        rating: i === fresh.length - 1 ? rating : undefined,
      }));
      await addWatches(entry, drafts);
      result.reads = fresh.length;
    } else if (!entry.rating && toRating(ub.rating)) {
      // Rated on Hardcover after the read came across: put the rating on your latest read here
      const latest = (await Watch.find({ completionId: entry.id })).sort((a, b) =>
        String(b.finishedOn ?? '').localeCompare(String(a.finishedOn ?? ''))
      )[0];
      if (latest && !latest.rating) {
        latest.rating = toRating(ub.rating);
        await latest.save();
        await refreshSummary(entry);
      }
    }
    result.readIds = (ub.user_book_reads ?? []).filter((r) => r.finished_at).map((r) => r.id);
  }

  return result;
}

// Handles one page of changed books. offset 0 starts a new run from the bookmark;
// the bookmark only moves once a whole run finishes with nothing failed.
export async function syncBatch({ uid, conn, token, offset }) {
  if (offset === 0 || !conn.run?.since) {
    conn.run = { since: conn.syncedThrough, newest: null, failed: 0 };
  }
  const books = await changedBooks(token, conn.run.since, offset);
  const out = { added: 0, moved: 0, reads: 0, unchanged: 0, failed: 0, unmatched: [] };
  let newest = conn.run.newest ?? null;
  const later = (a, b) => (!a || b > a ? b : a);

  for (const ub of books) {
    const key = { userId: uid, userBookId: ub.id };
    const ledger = await HardcoverBook.findOne(key);
    if (ledger?.updatedAt === ub.updated_at) {
      out.unchanged++;
      newest = later(newest, ub.updated_at);
      continue;
    }

    try {
      const r = await applyBook(uid, ub, ledger);
      if (r.outcome === 'unmatched') out.unmatched.push(r.label);
      if (r.created) out.added++;
      if (r.moved) out.moved++;
      out.reads += r.reads ?? 0;
      if (r.outcome !== 'unmatched' && !r.created && !r.moved && !r.reads) out.unchanged++;

      await HardcoverBook.updateOne(
        key,
        {
          $set: { updatedAt: ub.updated_at, outcome: r.outcome, title: r.label, completionId: r.completionId },
          ...(r.readIds?.length ? { $addToSet: { readIds: { $each: r.readIds } } } : {}),
        },
        { upsert: true }
      );
      newest = later(newest, ub.updated_at);
    } catch (err) {
      if (err.status === 401) throw err;
      // Probably temporary (Google Books busy, say). It gets another go next sync.
      out.failed++;
      console.error(`Hardcover sync failed for "${ub.book?.title}":`, err.message);
    }
  }

  const done = books.length < PAGE;
  conn.run = { since: conn.run.since, newest, failed: conn.run.failed + out.failed };
  if (done) {
    if (conn.run.failed === 0 && newest) conn.syncedThrough = newest;
    conn.run = undefined;
  }
  conn.lastSyncAt = new Date();
  await conn.save();

  return { ...out, done, nextOffset: offset + books.length };
}
