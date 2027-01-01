import mongoose from 'mongoose';

// One document per watched episode. If the document exists, the episode is watched.
const episodeLogSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    completionId: { type: String, required: true },
    seasonNumber: { type: Number, required: true, min: 0 },
    episodeNumber: { type: Number, required: true, min: 1 },
    rating: {
      type: Number,
      min: 0.5,
      max: 5,
      validate: {
        validator: (v) => Number.isInteger(v * 2),
        message: 'Ratings go in half-star steps.',
      },
    },
    watchedAt: { type: Date },
  },
  { timestamps: true }
);

// An episode can only be logged once per show entry
episodeLogSchema.index(
  { completionId: 1, seasonNumber: 1, episodeNumber: 1 },
  { unique: true }
);
episodeLogSchema.index({ watchedAt: 1 });
episodeLogSchema.index({ userId: 1, watchedAt: 1 });

episodeLogSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret._id;
    delete ret.__v;
    delete ret.userId;
    delete ret.completionId;
    delete ret.updatedAt;
    return ret;
  },
});

export default mongoose.model('EpisodeLog', episodeLogSchema);