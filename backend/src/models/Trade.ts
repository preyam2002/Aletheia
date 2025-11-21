import mongoose, { Schema, Document } from 'mongoose';

export interface ITrade extends Document {
  marketId: string;
  trader: string;
  side?: boolean; // DEPRECATED: true = YES, false = NO (for binary markets, backward compatibility)
  outcomeIndex: number; // Index of outcome purchased (0 = YES/first outcome, 1 = NO/second outcome, etc.)
  quantity: number;
  cost: number;
  timestamp: number;
  txDigest: string;
  probabilityAfter: number;
  isSell?: boolean; // true if this is a sell transaction, false/undefined if buy
}

const TradeSchema: Schema = new Schema({
  marketId: { type: String, required: true, index: true },
  trader: { type: String, required: true },
  side: { type: Boolean }, // Optional for backward compatibility
  outcomeIndex: { type: Number, required: true },
  quantity: { type: Number, required: true },
  cost: { type: Number, required: true },
  timestamp: { type: Number, required: true },
  txDigest: { type: String, required: true },
  probabilityAfter: { type: Number, required: true },
  isSell: { type: Boolean, default: false },
});

TradeSchema.index({ marketId: 1, timestamp: 1 });

export default mongoose.model<ITrade>('Trade', TradeSchema);
