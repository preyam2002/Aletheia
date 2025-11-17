import mongoose, { Schema, Document } from 'mongoose';

export interface IOracleOpinion {
  oracleId: string;
  oracleAddress: string;
  oracleName: string;
  vote: boolean | null; // true = YES, false = NO, null = UNDECIDED/INVALID
  confidence: number; // 0-100
  reasoning: string;
  evidence?: string;
  submittedAt: Date;
  responseTime: number; // Seconds from request to submission
}

export interface IOracleResolution extends Document {
  resolutionId: string;
  marketId: string;
  marketStatement: string;
  requestedBy: string; // Address of requester
  requestedAt: Date;
  votingDeadline: Date;
  status: 'pending' | 'voting' | 'resolved' | 'disputed' | 'cancelled';
  requiredVotes: number; // Minimum number of oracle votes needed
  requiredConsensus: number; // Percentage agreement needed (e.g., 75)
  opinions: IOracleOpinion[];
  finalResolution?: {
    outcome: boolean; // Final YES/NO
    consensusReached: boolean;
    votesYes: number;
    votesNo: number;
    votesUndecided: number;
    consensusPercentage: number;
    resolvedAt: Date;
    executedOnChain: boolean;
    transactionDigest?: string;
  };
  metadata: {
    category: string;
    closeTime: Date;
    totalVolume: number;
    participantCount: number;
  };
  disputes?: {
    disputedBy: string;
    reason: string;
    disputedAt: Date;
  }[];
  createdAt: Date;
  updatedAt: Date;
}

const OracleOpinionSchema = new Schema<IOracleOpinion>({
  oracleId: { type: String, required: true },
  oracleAddress: { type: String, required: true },
  oracleName: { type: String, required: true },
  vote: { type: Boolean, default: null },
  confidence: { type: Number, required: true, min: 0, max: 100 },
  reasoning: { type: String, required: true },
  evidence: String,
  submittedAt: { type: Date, default: Date.now },
  responseTime: { type: Number, required: true },
});

const OracleResolutionSchema = new Schema<IOracleResolution>(
  {
    resolutionId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    marketId: {
      type: String,
      required: true,
      index: true,
    },
    marketStatement: {
      type: String,
      required: true,
    },
    requestedBy: {
      type: String,
      required: true,
    },
    requestedAt: {
      type: Date,
      default: Date.now,
    },
    votingDeadline: {
      type: Date,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['pending', 'voting', 'resolved', 'disputed', 'cancelled'],
      default: 'pending',
      index: true,
    },
    requiredVotes: {
      type: Number,
      default: 3,
      min: 1,
    },
    requiredConsensus: {
      type: Number,
      default: 75,
      min: 51,
      max: 100,
    },
    opinions: [OracleOpinionSchema],
    finalResolution: {
      outcome: Boolean,
      consensusReached: Boolean,
      votesYes: Number,
      votesNo: Number,
      votesUndecided: Number,
      consensusPercentage: Number,
      resolvedAt: Date,
      executedOnChain: Boolean,
      transactionDigest: String,
    },
    metadata: {
      category: String,
      closeTime: Date,
      totalVolume: Number,
      participantCount: Number,
    },
    disputes: [
      {
        disputedBy: String,
        reason: String,
        disputedAt: { type: Date, default: Date.now },
      },
    ],
  },
  {
    timestamps: true,
  }
);

// Indexes
OracleResolutionSchema.index({ marketId: 1, status: 1 });
OracleResolutionSchema.index({ status: 1, votingDeadline: 1 });
OracleResolutionSchema.index({ 'opinions.oracleId': 1 });

export const OracleResolution = mongoose.model<IOracleResolution>(
  'OracleResolution',
  OracleResolutionSchema
);
