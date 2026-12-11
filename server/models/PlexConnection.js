import mongoose from 'mongoose';

const plexConnectionSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true },
    clientId: { type: String, required: true },
    token: { type: String }, // encrypted
    pending: { id: Number, code: String }, // a sign-in waiting to be approved
    timeZone: { type: String, default: 'UTC' },
    serverId: { type: String },
    serverName: { type: String },
    lastViewedAt: { type: Number, default: 0 }, // bookmark: newest play we've handled
    lastSyncAt: { type: Date },
    autoSync: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('PlexConnection', plexConnectionSchema);