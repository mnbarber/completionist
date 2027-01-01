import mongoose from 'mongoose';

// One document per time you finished a title. A library entry can have many.
const watchSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    completionId: { type: String, required: true, index: true },
    mediaType: { type: String, enum: ['movie', 'tv', 'book', 'game'], required: true },
    rating: {
      type: Number,
      min: 0.5,
      max: 5,
      validate: {
        validator: (v) => Number.isInteger(v * 2),
        message: 'Ratings go in half-star steps.',
      },
    },
    finishedOn: { type: String },
    rewatch: { type: Boolean, default: false },
  },
  { timestamps: true }
);

watchSchema.index({ finishedOn: 1 });
watchSchema.index({ userId: 1, finishedOn: -1 });

watchSchema.set('toJSON', {
  transform: (_doc, ret) => ({
    id: ret._id.toString(),
    completionId: ret.completionId,
    mediaType: ret.mediaType,
    rating: ret.rating,
    finishedOn: ret.finishedOn,
    rewatch: ret.rewatch,
    createdAt: ret.createdAt,
  }),
});

export default mongoose.model('Watch', watchSchema);