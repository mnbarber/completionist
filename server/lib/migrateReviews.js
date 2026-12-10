import Completion from '../models/Completion.js';
import Watch from '../models/Watch.js';
import Review from '../models/Review.js';
import { byLatest, refreshSummary } from './watches.js';

// Safe to run on every start: each step only touches what hasn't been converted yet
export async function migrateReviews() {
  // 1. Reviews used to be one per title, so that unique index has to go
  try {
    await Review.collection.dropIndex('userId_1_mediaType_1_externalId_1');
    console.log('Dropped the old one-review-per-title index');
  } catch {
    // Already gone
  }

  // 2. Reviews from before belong to the author's latest log of that title
  const loose = await Review.find({ watchId: { $exists: false } });
  for (const review of loose) {
    try {
      const entry = await Completion.findOne({
        userId: review.userId,
        mediaType: review.mediaType,
        externalId: review.externalId,
      });
      const watches = entry ? await Watch.find({ completionId: entry.id }) : [];
      if (watches.length === 0) {
        await review.deleteOne();
        continue;
      }
      const [latest] = watches.sort(byLatest);
      review.watchId = latest.id;
      review.completionId = entry.id;
      await review.save();
    } catch (err) {
      console.error(`Could not migrate review ${review.id}: ${err.message}`);
    }
  }

  // 3. Notes on logs become reviews. The raw collection is used because Watch has no notes field now.
  const withNotes = await Watch.collection
    .find({ notes: { $type: 'string', $ne: '' } })
    .toArray();
  let converted = 0;

  for (const raw of withNotes) {
    try {
      const watchId = String(raw._id);
      const text = raw.notes.trim();

      if (text && !(await Review.exists({ watchId }))) {
        const entry = await Completion.findById(raw.completionId);
        if (entry) {
          await Review.create({
            userId: raw.userId,
            watchId,
            completionId: raw.completionId,
            mediaType: raw.mediaType,
            externalId: entry.externalId,
            title: entry.title,
            text: text.slice(0, 5000),
            spoiler: false,
          });
          converted++;
        }
      }
      await Watch.collection.updateOne({ _id: raw._id }, { $unset: { notes: '' } });
    } catch (err) {
      console.error(`Could not convert a note: ${err.message}`);
    }
  }
  if (converted > 0) console.log(`Turned ${converted} notes into reviews`);

  // 4. Finished entries get a copy of their latest log's review for cards to show
  const stale = await Completion.find({ status: 'done', review: { $exists: false } });
  for (const entry of stale) {
    try {
      await refreshSummary(entry);
    } catch (err) {
      console.error(`Could not refresh "${entry.title}": ${err.message}`);
    }
  }
}