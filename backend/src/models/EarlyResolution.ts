import mongoose, { Schema, Document } from 'mongoose';

export interface IEarlyResolution extends Document {
  marketId: string;
  requester: string; // User's SUI address
  sealBlobId: string; // SEAL encrypted evidence on Walrus
  depositAmount: number; // Amount deposited (1 SUI)
  depositTxDigest: string; // Transaction digest of deposit
  status: 'pending' | 'approved' | 'rejected' | 'refunded';
  reviewedBy?: string; // Oracle address
  reviewNotes?: string;
  refundTxDigest?: string;
  createdAt: Date;
  resolvedAt?: Date;
}

const EarlyResolutionSchema = new Schema<IEarlyResolution>(
  {
    marketId: {
      type: String,
      required: true,
      index: true,
    },
    requester: {
      type: String,
      required: true,
      index: true,
    },
    sealBlobId: {
      type: String,
      required: true,
    },
    depositAmount: {
      type: Number,
      required: true,
      default: 1000000000, // 1 SUI in MIST
    },
    depositTxDigest: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'refunded'],
      default: 'pending',
      index: true,
    },
    reviewedBy: String,
    reviewNotes: String,
    refundTxDigest: String,
    resolvedAt: Date,
  },
  {
    timestamps: true,
  }
);

// Indexes
EarlyResolutionSchema.index({ marketId: 1, status: 1 });
EarlyResolutionSchema.index({ requester: 1, createdAt: -1 });

export const EarlyResolution = mongoose.model<IEarlyResolution>(
  'EarlyResolution',
  EarlyResolutionSchema
);
