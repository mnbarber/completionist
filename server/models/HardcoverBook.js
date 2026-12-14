import mongoose from 'mongoose';

// What we've done with each book on someone's Hardcover shelves, so a sync never
// adds the same read twice and never brings back a book they deleted here.
const hardcoverBookSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    userBookId: { type: Number, required: true }, // Hardcover's id for this book on their shelf
    updatedAt: { type: String }, // Hardcover's last change we handled
    completionId: { type: String },
    readIds: { type: [Number], default: [] }, // Hardcover reads already logged here
    title: { type: String },
    outcome: { type: String, enum: ['synced', 'unmatched', 'skipped'], required: true },
  },
  { timestamps: false }
);

hardcoverBookSchema.index({ userId: 1, userBookId: 1 }, { unique: true });

export default mongoose.model('HardcoverBook', hardcoverBookSchema);
