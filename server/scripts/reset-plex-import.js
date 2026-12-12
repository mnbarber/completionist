import 'dotenv/config';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Completion from '../models/Completion.js';
import Watch from '../models/Watch.js';
import Review from '../models/Review.js';
import EpisodeLog from '../models/EpisodeLog.js';
import PlexConnection from '../models/PlexConnection.js';
import PlexPlay from '../models/PlexPlay.js';
import PlayPrompt from '../models/PlayPrompt.js';

// Usage: node scripts/reset-plex-import.js <username> [--apply]
const username = process.argv[2];
const apply = process.argv.includes('--apply');
if (!username) {
  console.error('Usage: node scripts/reset-plex-import.js <username> [--apply]');
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI);

const user = await User.findOne({ username });
if (!user) throw new Error(`No user named ${username}`);
const uid = user.uid;

const conn = await PlexConnection.findOne({ userId: uid });
if (!conn) throw new Error('That user has no Plex connection');
const since = conn.createdAt;

const completions = await Completion.find({ userId: uid, createdAt: { $gte: since } });
const ids = completions.map((c) => c.id);
const watches = await Watch.find({ userId: uid, completionId: { $in: ids } });
const watchIds = watches.map((w) => w.id);

const counts = {
  completions: completions.length,
  watches: watches.length,
  reviews: await Review.countDocuments({ watchId: { $in: watchIds } }),
  episodeLogs: await EpisodeLog.countDocuments({ userId: uid, completionId: { $in: ids } }),
  plexPlays: await PlexPlay.countDocuments({ userId: uid }),
  prompts: await PlayPrompt.countDocuments({ userId: uid }),
};

console.log(`User ${username}, connected ${since.toISOString()}`);
console.log(apply ? 'Deleting:' : 'Dry run, would delete:', counts);
console.log('Titles:', completions.map((c) => c.title).slice(0, 40).join(', '));

if (apply) {
  await Review.deleteMany({ watchId: { $in: watchIds } });
  await Watch.deleteMany({ userId: uid, completionId: { $in: ids } });
  await EpisodeLog.deleteMany({ userId: uid, completionId: { $in: ids } });
  await Completion.deleteMany({ userId: uid, _id: { $in: completions.map((c) => c._id) } });
  await PlexPlay.deleteMany({ userId: uid });
  await PlayPrompt.deleteMany({ userId: uid });
  conn.lastViewedAt = 0;
  await conn.save();
  console.log('Done. His next sync starts fresh.');
}

await mongoose.disconnect();