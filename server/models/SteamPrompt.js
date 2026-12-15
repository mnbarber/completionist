import mongoose from 'mongoose';

// A "Finished it?" card for a game you played a good while and then stopped
const steamPromptSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    appId: { type: Number, required: true },
    rawgId: { type: String, required: true },
    title: { type: String, required: true },
    posterUrl: { type: String },
    year: { type: Number },
    playtime: { type: Number }, // minutes
    lastPlayed: { type: Number }, // unix seconds
    achieved: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    // later: asks again if you play it again; done and dnf never ask again
    status: { type: String, enum: ['pending', 'done', 'later', 'dnf'], default: 'pending' },
  },
  { timestamps: true }
);

steamPromptSchema.index({ userId: 1, appId: 1 }, { unique: true });
steamPromptSchema.index({ userId: 1, status: 1, lastPlayed: -1 });

export default mongoose.model('SteamPrompt', steamPromptSchema);
