import mongoose, { Document, Schema } from 'mongoose';

export interface IPriceHistory extends Document {
  marketId: string;
  // Binary market fields
  probabilityYes?: number; // in basis points (0-10000)
  probabilityNo?: number; // in basis points (0-10000)
  // Multi-outcome market fields
  outcomeProbabilities?: number[]; // Array of probabilities for each outcome
  outcomeCount?: number; // Number of outcomes
  volume24h: number;
  trades24h: number;
  liquidity: number;
  timestamp: Date;
}

const PriceHistorySchema = new Schema<IPriceHistory>(
  {
    marketId: { type: String, required: true, index: true },
    probabilityYes: { type: Number },
    probabilityNo: { type: Number },
    outcomeProbabilities: { type: [Number] },
    outcomeCount: { type: Number },
    volume24h: { type: Number, default: 0 },
    trades24h: { type: Number, default: 0 },
    liquidity: { type: Number, default: 0 },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false }
);

// Compound index for efficient time-series queries
PriceHistorySchema.index({ marketId: 1, timestamp: -1 });
PriceHistorySchema.index({ timestamp: -1 });

export const PriceHistory = mongoose.model<IPriceHistory>('PriceHistory', PriceHistorySchema);
