import mongoose, { Schema, Document } from 'mongoose';

export interface IProbabilitySnapshot extends Document {
  marketId: string;
  timestamp: number;
  // Binary market fields (for backward compatibility)
  probabilityYes?: number;
  qYes?: number;
  qNo?: number;
  // Multi-outcome market fields
  outcomeProbabilities?: number[]; // Array of probabilities in basis points (0-10000) for each outcome
  outcomeShares?: number[]; // Array of share quantities for each outcome
  outcomeCount?: number; // Number of outcomes for this market
}

const ProbabilitySnapshotSchema: Schema = new Schema({
  marketId: { type: String, required: true, index: true },
  timestamp: { type: Number, required: true },
  // Binary market fields (for backward compatibility)
  probabilityYes: { type: Number },
  qYes: { type: Number },
  qNo: { type: Number },
  // Multi-outcome market fields
  outcomeProbabilities: { type: [Number] }, // Array of probabilities
  outcomeShares: { type: [Number] }, // Array of share quantities
  outcomeCount: { type: Number },
});

ProbabilitySnapshotSchema.index({ marketId: 1, timestamp: 1 });

export default mongoose.model<IProbabilitySnapshot>(
  'ProbabilitySnapshot',
  ProbabilitySnapshotSchema
);
