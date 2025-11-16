import mongoose, { Document, Schema } from 'mongoose';

export interface IResolution extends Document {
  marketId: string;
  proposedBy: string; // wallet address
  proposedOutcome: boolean; // true = YES won, false = NO won
  evidence: {
    title: string;
    description: string;
    sourceUrls: string[];
    submittedAt: Date;
  };
  votes: {
    yes: number; // votes for this resolution
    no: number; // votes against this resolution
    voters: Array<{
      address: string;
      vote: 'yes' | 'no';
      weight: number; // stake-weighted voting
      timestamp: Date;
    }>;
  };
  status: 'pending' | 'approved' | 'rejected' | 'disputed';
  createdAt: Date;
  resolvedAt?: Date;
}

const ResolutionSchema = new Schema<IResolution>(
  {
    marketId: { type: String, required: true, index: true },
    proposedBy: { type: String, required: true },
    proposedOutcome: { type: Boolean, required: true },
    evidence: {
      title: { type: String, required: true },
      description: { type: String, required: true },
      sourceUrls: [{ type: String }],
      submittedAt: { type: Date, default: Date.now },
    },
    votes: {
      yes: { type: Number, default: 0 },
      no: { type: Number, default: 0 },
      voters: [
        {
          address: { type: String, required: true },
          vote: { type: String, enum: ['yes', 'no'], required: true },
          weight: { type: Number, default: 1 },
          timestamp: { type: Date, default: Date.now },
        },
      ],
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'disputed'],
      default: 'pending',
    },
    resolvedAt: { type: Date },
  },
  { timestamps: true }
);

// Indexes
ResolutionSchema.index({ marketId: 1, status: 1 });
ResolutionSchema.index({ createdAt: -1 });
ResolutionSchema.index({ status: 1 });

export const Resolution = mongoose.model<IResolution>('Resolution', ResolutionSchema);
