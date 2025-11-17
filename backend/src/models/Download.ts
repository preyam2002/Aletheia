import mongoose, { Schema, Document } from 'mongoose';

export interface IDownload extends Document {
  marketId: string;
  buyerAddress: string;
  evidenceType: 'text' | 'media';
  price: number; // SUI paid
  transactionDigest?: string; // Optional: on-chain payment verification
  downloadedAt: number; // Unix timestamp
  ipAddress?: string; // Optional: for rate limiting
}

const DownloadSchema: Schema = new Schema({
  marketId: {
    type: String,
    required: true,
    index: true, // For efficient queries by market
  },
  buyerAddress: {
    type: String,
    required: true,
    index: true, // For efficient queries by user
  },
  evidenceType: {
    type: String,
    enum: ['text', 'media'],
    required: true,
  },
  price: {
    type: Number,
    required: true,
    min: 0,
  },
  transactionDigest: {
    type: String,
    index: true, // For on-chain verification lookups
  },
  downloadedAt: {
    type: Number,
    required: true,
    default: Date.now,
    index: true, // For time-based queries
  },
  ipAddress: {
    type: String,
  },
}, {
  timestamps: true, // Adds createdAt and updatedAt automatically
});

// Compound index for preventing duplicate downloads (if needed)
DownloadSchema.index({ marketId: 1, buyerAddress: 1 });

// Index for leaderboard queries (most downloaded evidence)
DownloadSchema.index({ marketId: 1, downloadedAt: -1 });

export default mongoose.model<IDownload>('Download', DownloadSchema);
