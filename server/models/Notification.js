import mongoose from 'mongoose';

// Something that happened to you: a new follower, or a like or emoji on one of your reviews
const notificationSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true }, // who it's for
    actorId: { type: String, required: true }, // who did it
    type: { type: String, enum: ['follow', 'like', 'reaction'], required: true },
    reviewId: { type: String, default: null },
    reactionKey: { type: String, default: null },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// One per action, so unfollowing and following again doesn't pile up copies
notificationSchema.index(
  { userId: 1, actorId: 1, type: 1, reviewId: 1, reactionKey: 1 },
  { unique: true }
);
notificationSchema.index({ userId: 1, updatedAt: -1 });
// Old ones clean themselves up after 90 days
notificationSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export default mongoose.model('Notification', notificationSchema);
