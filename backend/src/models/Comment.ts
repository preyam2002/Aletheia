import mongoose, { Schema, Document } from 'mongoose';

export interface IComment extends Document {
  commentId: number;
  marketId: string;
  author: string;
  walrusCid: string;
  timestamp: number;
  parentId?: number;
  isEncrypted: boolean;
  unlockPrice: number;
  upvotes: number;
  upvoters: string[];
  purchasers: string[];
  earningsAmount: number;
  authorKeyBlobId?: string;
  purchaserKeyBlobId?: string;
}

const CommentSchema: Schema = new Schema({
  commentId: { type: Number, required: true, index: true },
  marketId: { type: String, required: true, index: true },
  author: { type: String, required: true, index: true },
  walrusCid: { type: String, required: true },
  timestamp: { type: Number, required: true },
  parentId: { type: Number, required: false },
  isEncrypted: { type: Boolean, required: true, default: false },
  unlockPrice: { type: Number, required: true, default: 0 },
  upvotes: { type: Number, required: true, default: 0 },
  upvoters: { type: [String], required: true, default: [] },
  purchasers: { type: [String], required: true, default: [] },
  earningsAmount: { type: Number, required: true, default: 0 },
  authorKeyBlobId: { type: String, required: false },
  purchaserKeyBlobId: { type: String, required: false },
});

// Compound index for efficient queries
CommentSchema.index({ marketId: 1, timestamp: -1 });
CommentSchema.index({ marketId: 1, parentId: 1 });

export default mongoose.model<IComment>('Comment', CommentSchema);
