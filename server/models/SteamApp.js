import mongoose from 'mongoose';

// Which RAWG game each Steam app is, shared by everyone so each game is only looked up once
const steamAppSchema = new mongoose.Schema({
  appId: { type: Number, required: true, unique: true },
  rawgId: { type: String, default: null, index: true },
  name: { type: String },
  checkedAt: { type: Date, required: true },
});

export default mongoose.model('SteamApp', steamAppSchema);
