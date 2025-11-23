import mongoose, { Schema, Document } from 'mongoose';

export interface IComment extends Document {
  commentId: string;
  marketId: string;
  author: string;
  unencrypted_walrus_cid?: string;
  preview_walrus_cid?: string;
  walrusCid: string;
  timestamp: number;
  parentId?: string;
  isEncrypted: boolean;
  unlockPrice: number;
  upvotes: number;
  upvoters: string[];
  purchasers: string[];
  earningsAmount: number;
  // Note: SEAL handles encryption keys automatically, no need to store them
}

const CommentSchema: Schema = new Schema({
  commentId: { type: String, required: true, index: true },
  marketId: { type: String, required: true, index: true },
  author: { type: String, required: true, index: true },
  unencrypted_walrus_cid: { type: String, required: false },
  preview_walrus_cid: { type: String, required: false },
  walrusCid: { type: String, required: true },
  timestamp: { type: Number, required: true },
  parentId: { type: String, required: false },
  isEncrypted: { type: Boolean, required: true, default: false },
  unlockPrice: { type: Number, required: true, default: 0 },
  upvotes: { type: Number, required: true, default: 0 },
  upvoters: { type: [String], required: true, default: [] },
  purchasers: { type: [String], required: true, default: [] },
  earningsAmount: { type: Number, required: true, default: 0 },
});

// Compound index for efficient queries
CommentSchema.index({ marketId: 1, timestamp: -1 });
CommentSchema.index({ marketId: 1, parentId: 1 });

export default mongoose.model<IComment>('Comment', CommentSchema);
