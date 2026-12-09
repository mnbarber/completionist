import Watch from '../models/Watch.js';

// Newest first: dated watches by date, then undated ones by when they were logged
export function byLatest(a, b) {
  if (a.finishedOn && b.finishedOn && a.finishedOn !== b.finishedOn) {
    return b.finishedOn.localeCompare(a.finishedOn);
  }
  if (a.finishedOn && !b.finishedOn) return -1;
  if (!a.finishedOn && b.finishedOn) return 1;
  return b.createdAt - a.createdAt;
}

// The entry shows its latest watch, so copy that watch's details onto it
export async function refreshSummary(completion) {
  const watches = await Watch.find({ completionId: completion.id });
  if (watches.length === 0) return completion;

  const [latest] = watches.sort(byLatest);
  completion.rating = latest.rating;
  completion.finishedOn = latest.finishedOn;
  completion.notes = latest.notes;
  completion.rewatch = watches.length > 1 || latest.rewatch;
  completion.watchCount = watches.length;
  await completion.save();
  return completion;
}

export async function addWatches(completion, drafts) {
  const watches = await Watch.insertMany(
    drafts.map((d) => ({
      userId: completion.userId,
      completionId: completion.id,
      mediaType: completion.mediaType,
      rating: d.rating,
      finishedOn: d.finishedOn,
      rewatch: d.rewatch === true,
      notes: d.notes ?? '',
    }))
  );
  await refreshSummary(completion);
  return watches;
}