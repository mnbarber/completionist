import mongoose from 'mongoose';

const itemSchema = new mongoose.Schema(
  {
    mediaType: { type: String, enum: ['movie', 'tv', 'book', 'game'], required: true },
    externalId: { type: String, required: true, maxlength: 200 },
    title: { type: String, required: true, maxlength: 300 },
    year: { type: Number },
    posterUrl: { type: String, maxlength: 500 },
    creator: { type: String, maxlength: 200 },
    addedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const listSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    title: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, default: '', trim: true, maxlength: 500 },
    visibility: { type: String, enum: ['public', 'private'], default: 'public' },
    ranked: { type: Boolean, default: false },
    items: {
      type: [itemSchema],
      default: [],
      validate: { validator: (v) => v.length <= 200, message: 'A list can hold up to 200 items.' },
    },
    likedBy: { type: [String], default: [] },
    likeCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

listSchema.index({ userId: 1, updatedAt: -1 });
listSchema.index({ visibility: 1, likeCount: -1, updatedAt: -1 });

export default mongoose.model('List', listSchema);