import mongoose from 'mongoose';

// News about something you follow: a new season of a show you watch, a new book from an author
// you read, a new game in a series you play, or something on your want list coming out.
// Kept apart from Notification, which is about things people did, but shown in the same bell.
const releaseAlertSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    // One alert per release and phase, e.g. "season:95396:3:out", so checks never repeat one
    key: { type: String, required: true },
    kind: { type: String, enum: ['season', 'book', 'game'], required: true },
    phase: { type: String, enum: ['upcoming', 'out'], required: true },
    // Why you're hearing about it: 'library' (it's yours, or on your want list),
    // 'author' (by someone you read) or 'series' (next in a series you play)
    reason: { type: String, enum: ['library', 'author', 'series'], default: 'library' },
    mediaType: { type: String, enum: ['tv', 'book', 'game'] },
    externalId: { type: String, default: null }, // for the details link, when we have one
    url: { type: String, default: null }, // somewhere else to read about it, when we don't
    title: { type: String, required: true },
    detail: { type: String, default: '' }, // "Season 3", the author, or the series it's part of
    posterUrl: { type: String, default: null },
    releaseOn: { type: String, default: null }, // YYYY-MM-DD
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

releaseAlertSchema.index({ userId: 1, key: 1 }, { unique: true });
releaseAlertSchema.index({ userId: 1, createdAt: -1 });
// Old ones clean themselves up after 90 days, like other notifications
releaseAlertSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export default mongoose.model('ReleaseAlert', releaseAlertSchema);
