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
    }
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);