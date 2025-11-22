import mongoose, { Document, Schema } from 'mongoose';

export interface IPosition extends Document {
  trader: string; // wallet address
  marketId: string;
  statement: string;
  category?: string;
  position: 'YES' | 'NO' | string; // For multi-outcome, can be "Outcome 0", "Outcome 1", etc. or outcome name
  outcomeIndex?: number; // For multi-outcome markets, the index of the outcome
  shares: number;
  avgEntryPrice: number; // average price paid per share
  totalCost: number; // total SUI spent
  currentPrice: number; // current market price for this position
  unrealizedPnL: number; // current P/L (not closed yet)
  lastUpdated: Date;
  marketStatus: 'active' | 'closed' | 'resolved';
  createdAt: Date;
  updatedAt: Date;
}

const PositionSchema = new Schema<IPosition>(
  {
    trader: { type: String, required: true, index: true },
    marketId: { type: String, required: true, index: true },
    statement: { type: String, required: true },
    category: { type: String },
    position: { type: String, required: true },
    outcomeIndex: { type: Number }, // For multi-outcome markets
    shares: { type: Number, required: true, default: 0 },
    avgEntryPrice: { type: Number, required: true },
    totalCost: { type: Number, required: true },
    currentPrice: { type: Number, required: true },
    unrealizedPnL: { type: Number, required: true, default: 0 },
    lastUpdated: { type: Date, default: Date.now },
    marketStatus: {
      type: String,
      enum: ['active', 'closed', 'resolved'],
      default: 'active'
    },
  },
  { timestamps: true }
);

// Compound index for efficient queries
PositionSchema.index({ trader: 1, marketId: 1, position: 1 });
PositionSchema.index({ trader: 1, marketStatus: 1 });
PositionSchema.index({ lastUpdated: -1 });

export const Position = mongoose.model<IPosition>('Position', PositionSchema);
