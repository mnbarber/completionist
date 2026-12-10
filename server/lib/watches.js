import Watch from '../models/Watch.js';
import Review from '../models/Review.js';

// Newest first: dated logs by date, then undated ones by when they were logged
export function byLatest(a, b) {
  if (a.finishedOn && b.finishedOn && a.finishedOn !== b.finishedOn) {
    return b.finishedOn.localeCompare(a.finishedOn);
  }
  if (a.finishedOn && !b.finishedOn) return -1;
  if (!a.finishedOn && b.finishedOn) return 1;
  return b.createdAt - a.createdAt;
}

// Create, change, or remove the review attached to one log
export async function applyReview(watch, completion, { review, spoiler }) {
  const existing = await Review.findOne({ watchId: watch.id });

  // Not mentioned at all: leave the review alone (only the spoiler flag may change)
  if (review === undefined) {
    if (existing && spoiler !== undefined) {
      existing.spoiler = spoiler === true;
      await existing.save();
    }
    return;
  }

  const text = typeof review === 'string' ? review.trim() : '';

  // Empty text means "no review"
  if (!text) {
    if (existing) await existing.deleteOne();
    return;
  }

  if (existing) {
    existing.text = text;
    if (spoiler !== undefined) existing.spoiler = spoiler === true;
    await existing.save();
    return;
  }

  await Review.create({
    userId: watch.userId,
    watchId: watch.id,
    completionId: completion.id,
    mediaType: completion.mediaType,
    externalId: completion.externalId,
    title: completion.title,
    text,
    spoiler: spoiler === true,
  });
}

// The entry shows its latest log, so copy that log's details (and review) onto it
export async function refreshSummary(completion) {
  const watches = await Watch.find({ completionId: completion.id });
  if (watches.length === 0) return completion;

  const [latest] = watches.sort(byLatest);
  const review = await Review.findOne({ watchId: latest.id });

  completion.rating = latest.rating;
  completion.finishedOn = latest.finishedOn;
  completion.rewatch = watches.length > 1 || latest.rewatch;
  completion.watchCount = watches.length;
  completion.review = review?.text ?? '';
  completion.spoiler = review?.spoiler ?? false;
  await completion.save();
  return completion;
}

// drafts: [{ rating, finishedOn, rewatch, review, spoiler }]
export async function addWatches(completion, drafts) {
  const watches = await Watch.insertMany(
    drafts.map((d) => ({
      userId: completion.userId,
      completionId: completion.id,
      mediaType: completion.mediaType,
      rating: d.rating,
      finishedOn: d.finishedOn,
      rewatch: d.rewatch === true,
    }))
  );

  for (let i = 0; i < watches.length; i++) {
    await applyReview(watches[i], completion, {
      review: drafts[i].review,
      spoiler: drafts[i].spoiler,
    });
  }

  await refreshSummary(completion);
  return watches;
}

// Logs as the browser sees them: each with its review text, if it has one
export async function withReviews(watches) {
  const reviews = await Review.find({ watchId: { $in: watches.map((w) => w.id) } });
  const byWatch = new Map(reviews.map((r) => [r.watchId, r]));

  return watches.map((w) => {
    const r = byWatch.get(w.id);
    return {
      ...w.toJSON(),
      review: r?.text ?? '',
      spoiler: r?.spoiler ?? false,
      likeCount: r?.likeCount ?? 0,
    };
  });
}