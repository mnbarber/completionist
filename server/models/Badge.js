import mongoose from 'mongoose';

// A badge someone has earned. Tiered badges get one row per tier (bronze, silver, ...).
// Once earned, a badge stays, even if the thing that earned it is later deleted.
const badgeSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    key: { type: String, required: true },
    tier: { type: Number, required: true, min: 1 },
    earnedAt: { type: Date, default: Date.now },
    seen: { type: Boolean, default: false }, // has the unlock pop-up been shown?
  },
  { timestamps: false }
);

badgeSchema.index({ userId: 1, key: 1, tier: 1 }, { unique: true });

export default mongoose.model('Badge', badgeSchema);
