import mongoose from 'mongoose';

// What we last saw of each Steam game you've played, so a sync only looks again at games
// you've played since, and the library can show your achievements without asking Steam
const steamGameSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    appId: { type: Number, required: true },
    name: { type: String },
    rawgId: { type: String, default: null }, // null: no match in the game database
    playtime: { type: Number, default: 0 }, // minutes
    lastPlayed: { type: Number, default: 0 }, // unix seconds
    total: { type: Number, default: 0 }, // achievements in the game
    unlocks: [{ _id: false, n: String, t: Number }], // achievement key, unlock time
    completionId: { type: String }, // the library entry the sync added or moved
    addedBySync: { type: Boolean, default: false },
    perfectLogged: { type: Boolean, default: false },
    askedFor: { type: Number }, // the lastPlayed a "Finished it?" card was made for
  },
  { timestamps: true }
);

steamGameSchema.index({ userId: 1, appId: 1 }, { unique: true });
steamGameSchema.index({ userId: 1, rawgId: 1 });

export default mongoose.model('SteamGame', steamGameSchema);
