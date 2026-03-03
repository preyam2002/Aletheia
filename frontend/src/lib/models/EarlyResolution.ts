import mongoose, { Schema, Document } from 'mongoose';

export interface IEarlyResolution extends Document {
  marketId: string;
  requester: string; // User's SUI address
  sealBlobId: string; // SEAL encrypted evidence on Walrus
  depositAmount: number; // Amount deposited (1 SUI)
  depositTxDigest: string; // Transaction digest of deposit
  status: 'pending' | 'voting' | 'approved' | 'rejected' | 'refunded';
  reviewedBy?: string; // Oracle address
  reviewNotes?: string;
  refundTxDigest?: string;
  createdAt: Date;
  resolvedAt?: Date;
  votingDeadline?: Date;
  requiredVotes: number; // Minimum number of oracle votes needed
  requiredConsensus: number; // Percentage agreement needed (e.g., 75)
  approveVotes: number;
  rejectVotes: number;
  abstainVotes: number;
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
      enum: ['pending', 'voting', 'approved', 'rejected', 'refunded'],
      default: 'voting',
      index: true,
    },
    reviewedBy: String,
    reviewNotes: String,
    refundTxDigest: String,
    resolvedAt: Date,
    votingDeadline: Date,
    requiredVotes: {
      type: Number,
      default: 3,
      min: 1,
    },
    requiredConsensus: {
      type: Number,
      default: 66, // 66% consensus (2 out of 3)
      min: 51,
      max: 100,
    },
    approveVotes: {
      type: Number,
      default: 0,
    },
    rejectVotes: {
      type: Number,
      default: 0,
    },
    abstainVotes: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
EarlyResolutionSchema.index({ marketId: 1, status: 1 });
EarlyResolutionSchema.index({ requester: 1, createdAt: -1 });
EarlyResolutionSchema.index({ status: 1, createdAt: -1 }); // For pending early resolutions query

export const EarlyResolution = mongoose.model<IEarlyResolution>(
  'EarlyResolution',
  EarlyResolutionSchema
);
