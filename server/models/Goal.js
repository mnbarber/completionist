import mongoose from 'mongoose';

const goalSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    year: { type: Number, required: true },
    mediaType: { type: String, enum: ['movie', 'tv', 'book', 'game'], required: true },
    target: { type: Number, required: true, min: 1, max: 1000 },
  },
  { timestamps: true }
);

// One goal per person, per year, per media type
goalSchema.index({ userId: 1, year: 1, mediaType: 1 }, { unique: true });

goalSchema.set('toJSON', {
  transform: (_doc, ret) => ({ year: ret.year, mediaType: ret.mediaType, target: ret.target }),
});

export default mongoose.model('Goal', goalSchema);