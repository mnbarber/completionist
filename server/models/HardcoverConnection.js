import mongoose from 'mongoose';

// Someone's link to their Hardcover account. Grimmory (and other apps) send reading there,
// and we read it back from Hardcover.
const hardcoverConnectionSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true },
    token: { type: String }, // their Hardcover API key, encrypted. Gone if Hardcover rejects it.
    hardcoverUserId: { type: Number },
    username: { type: String },
    // Bookmark: the newest Hardcover change we've fully handled
    syncedThrough: { type: String, default: '1970-01-01T00:00:00Z' },
    // The sync in progress: where it started, the newest change seen, and whether anything failed
    run: { since: String, newest: String, failed: { type: Number, default: 0 } },
    lastSyncAt: { type: Date },
    autoSync: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('HardcoverConnection', hardcoverConnectionSchema);
