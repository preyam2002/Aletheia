import mongoose, { Schema, Document } from 'mongoose';

export interface IEarlyResolutionVote extends Document {
  earlyResolutionId: string; // Reference to EarlyResolution
  marketId: string;
  oracleId: string;
  oracleAddress: string;
  oracleName: string;
  vote: 'approve' | 'reject' | 'abstain';
  confidence: number; // 0-100
  reasoning: string;
  submittedAt: Date;
}

const EarlyResolutionVoteSchema = new Schema<IEarlyResolutionVote>(
  {
    earlyResolutionId: {
      type: String,
      required: true,
      index: true,
    },
    marketId: {
      type: String,
      required: true,
      index: true,
    },
    oracleId: {
      type: String,
      required: true,
      index: true,
    },
    oracleAddress: {
      type: String,
      required: true,
    },
    oracleName: {
      type: String,
      required: true,
    },
    vote: {
      type: String,
      enum: ['approve', 'reject', 'abstain'],
      required: true,
    },
    confidence: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    reasoning: {
      type: String,
      required: true,
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index to ensure one vote per oracle per early resolution
EarlyResolutionVoteSchema.index(
  { earlyResolutionId: 1, oracleId: 1 },
  { unique: true }
);

export const EarlyResolutionVote = mongoose.model<IEarlyResolutionVote>(
  'EarlyResolutionVote',
  EarlyResolutionVoteSchema
);
