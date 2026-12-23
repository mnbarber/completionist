import mongoose from 'mongoose';

// When someone's library was last checked for new releases, so it happens about twice a day
const releaseCheckSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true },
  checkedAt: { type: Date, required: true },
});

export default mongoose.model('ReleaseCheck', releaseCheckSchema);
