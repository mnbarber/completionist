import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    uid: { type: String, required: true, unique: true },
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9_]{3,20}$/,
    },
    displayName: {
      type: String,
      trim: true,
      maxlength: 40,
      default: ''
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 160,
      default: ''
    },
    // Up to five library entries (by id) shown at the top of the profile, in order
    favorites: {
      type: [String],
      default: [],
      validate: { validator: (v) => v.length <= 5, message: 'You can pick up to 5 favorites.' },
    }
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);