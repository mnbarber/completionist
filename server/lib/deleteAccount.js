import { getAuth } from 'firebase-admin/auth';
import Completion from '../models/Completion.js';
import EpisodeLog from '../models/EpisodeLog.js';
import Follow from '../models/Follow.js';
import Badge from '../models/Badge.js';
import Goal from '../models/Goal.js';
import HardcoverBook from '../models/HardcoverBook.js';
import HardcoverConnection from '../models/HardcoverConnection.js';
import List from '../models/List.js';
import Notification from '../models/Notification.js';
import PlayPrompt from '../models/PlayPrompt.js';
import ReleaseAlert from '../models/ReleaseAlert.js';
import ReleaseCheck from '../models/ReleaseCheck.js';
import PlexConnection from '../models/PlexConnection.js';
import PlexPlay from '../models/PlexPlay.js';
import Review from '../models/Review.js';
import SteamConnection from '../models/SteamConnection.js';
import SteamGame from '../models/SteamGame.js';
import SteamPrompt from '../models/SteamPrompt.js';
import User from '../models/User.js';
import Watch from '../models/Watch.js';

/**
 * Removes a person and everything they made, for "Delete my account".
 * Their likes and emoji reactions come off other people's reviews and lists too,
 * so counts stay right. Their sign-in is deleted last, once their data is gone.
 */
export async function deleteAccount(uid) {
  // Take back likes first, while the counts can still be lowered to match
  await Promise.all([
    Review.updateMany({ likedBy: uid }, { $pull: { likedBy: uid }, $inc: { likeCount: -1 } }),
    List.updateMany({ likedBy: uid }, { $pull: { likedBy: uid }, $inc: { likeCount: -1 } }),
    Review.updateMany({ 'reactions.userId': uid }, { $pull: { reactions: { userId: uid } } }),
  ]);

  await Promise.all([
    Completion.deleteMany({ userId: uid }),
    Watch.deleteMany({ userId: uid }),
    Review.deleteMany({ userId: uid }),
    EpisodeLog.deleteMany({ userId: uid }),
    Goal.deleteMany({ userId: uid }),
    ReleaseAlert.deleteMany({ userId: uid }),
    ReleaseCheck.deleteMany({ userId: uid }),
    List.deleteMany({ userId: uid }),
    PlayPrompt.deleteMany({ userId: uid }),
    PlexPlay.deleteMany({ userId: uid }),
    PlexConnection.deleteMany({ userId: uid }),
    HardcoverConnection.deleteMany({ userId: uid }),
    HardcoverBook.deleteMany({ userId: uid }),
    Badge.deleteMany({ userId: uid }),
    SteamConnection.deleteMany({ userId: uid }),
    SteamGame.deleteMany({ userId: uid }),
    SteamPrompt.deleteMany({ userId: uid }),
    Follow.deleteMany({ $or: [{ followerId: uid }, { followingId: uid }] }),
    Notification.deleteMany({ $or: [{ userId: uid }, { actorId: uid }] }),
  ]);
  await User.deleteOne({ uid });

  try {
    await getAuth().deleteUser(uid);
  } catch (err) {
    // Already gone is fine; anything else is worth knowing about, but the data is deleted
    if (err.code !== 'auth/user-not-found') console.error('Deleting sign-in failed:', err.message);
  }
}
