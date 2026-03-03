import mongoose, { Document, Schema } from 'mongoose';

export interface IFollow extends Document {
  follower: string; // wallet address of the follower
  following: string; // wallet address being followed
  createdAt: Date;
}

const FollowSchema = new Schema<IFollow>(
  {
    follower: { type: String, required: true, index: true },
    following: { type: String, required: true, index: true },
  },
  { timestamps: true }
);

// Compound unique index to prevent duplicate follows
FollowSchema.index({ follower: 1, following: 1 }, { unique: true });
// Index for efficient follower/following queries
FollowSchema.index({ following: 1, createdAt: -1 });
FollowSchema.index({ follower: 1, createdAt: -1 });

export const Follow = mongoose.model<IFollow>('Follow', FollowSchema);
