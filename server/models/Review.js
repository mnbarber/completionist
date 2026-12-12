import mongoose from 'mongoose';

// One review per log (per watch, read, or play)
const reviewSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    watchId: { type: String, required: true },
    completionId: { type: String, required: true },
    mediaType: { type: String, enum: ['movie', 'tv', 'book', 'game'], required: true },
    externalId: { type: String },
    title: { type: String },
    text: { type: String, required: true, trim: true, maxlength: 5000 },
    spoiler: { type: Boolean, default: false },
    likedBy: { type: [String], default: [] },
    likeCount: { type: Number, default: 0 },
    // Emoji reactions from other people, by name ('love', 'laugh', ...). One of each per person.
    reactions: {
      type: [{ _id: false, key: { type: String, required: true }, userId: { type: String, required: true } }],
      default: [],
    },
  },
  { timestamps: true }
);

// Partial, so reviews from before this change (no watchId yet) don't count as duplicates
reviewSchema.index(
  { watchId: 1 },
  { unique: true, partialFilterExpression: { watchId: { $type: 'string' } } }
);
reviewSchema.index({ mediaType: 1, externalId: 1, likeCount: -1, createdAt: -1 });
reviewSchema.index({ completionId: 1 });

export default mongoose.model('Review', reviewSchema);