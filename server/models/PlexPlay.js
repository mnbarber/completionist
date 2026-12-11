import mongoose from 'mongoose';

// A record of every Plex play we've handled, so syncing twice never repeats anything
const plexPlaySchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    serverId: { type: String, required: true },
    historyKey: { type: String, required: true },
    title: { type: String },
    outcome: { type: String, enum: ['added', 'skipped', 'unmatched'] },
  },
  { timestamps: true }
);

plexPlaySchema.index({ userId: 1, serverId: 1, historyKey: 1 }, { unique: true });

export default mongoose.model('PlexPlay', plexPlaySchema);