import mongoose from 'mongoose';

const steamConnectionSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true },
    steamId: { type: String }, // set once connected
    personaName: { type: String },
    avatarUrl: { type: String },
    state: { type: String }, // a sign-in through Steam that hasn't come back yet
    timeZone: { type: String, default: 'UTC' },
    lastSyncAt: { type: Date },
    autoSync: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('SteamConnection', steamConnectionSchema);
