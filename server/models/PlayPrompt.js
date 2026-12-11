import mongoose from 'mongoose';

// One card in the "rate what you watched" deck
const playPromptSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    kind: { type: String, enum: ['movie', 'episode'], required: true },
    completionId: { type: String, required: true },
    watchId: { type: String }, // movies: the log to rate
    seasonNumber: { type: Number }, // episodes
    episodeNumber: { type: Number },
    title: { type: String, required: true }, // the movie, or the show's name
    subtitle: { type: String }, // "S1E3 · Episode name"
    posterUrl: { type: String },
    playedAt: { type: Date, required: true },
    status: { type: String, enum: ['pending', 'done', 'skipped'], default: 'pending' },
  },
  { timestamps: true }
);

playPromptSchema.index({ userId: 1, status: 1, playedAt: 1 });

// Never two cards for the same movie log or the same episode, even after it's been handled
playPromptSchema.index(
  { userId: 1, watchId: 1 },
  { unique: true, partialFilterExpression: { watchId: { $type: 'string' } } }
);
playPromptSchema.index(
  { userId: 1, completionId: 1, seasonNumber: 1, episodeNumber: 1 },
  { unique: true, partialFilterExpression: { kind: 'episode' } }
);

export default mongoose.model('PlayPrompt', playPromptSchema);