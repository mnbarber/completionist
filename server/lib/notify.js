import Notification from '../models/Notification.js';

// Notifications are a nice extra: if saving one fails, the follow or like still goes through
const quietly = (promise) =>
  promise.catch((err) => console.error('Notification failed:', err.message));

const keyOf = ({ userId, actorId, type, reviewId = null, reactionKey = null }) => ({
  userId,
  actorId,
  type,
  reviewId,
  reactionKey,
});

// Tell someone about it, or bring an old copy back to the top as unread
export function notify(event) {
  if (!event.userId || event.userId === event.actorId) return Promise.resolve();
  return quietly(
    Notification.updateOne(
      keyOf(event),
      { $set: { read: false, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
      { upsert: true, timestamps: false }
    )
  );
}

// Taken back (unfollowed, unliked), so the notification goes too
export function unnotify(event) {
  return quietly(Notification.deleteOne(keyOf(event)));
}
