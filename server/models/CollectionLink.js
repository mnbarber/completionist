import mongoose from 'mongoose';

// Which TMDB collection a movie belongs to ("Harry Potter Collection"), or null for none.
// Shared by everyone and kept in the database, so the Collections page doesn't have to
// ask TMDB about every movie in a library each time the server wakes up.
const collectionLinkSchema = new mongoose.Schema(
  {
    movieId: { type: String, required: true, unique: true },
    collectionId: { type: Number, default: null },
  },
  { timestamps: true }
);

export default mongoose.model('CollectionLink', collectionLinkSchema);
