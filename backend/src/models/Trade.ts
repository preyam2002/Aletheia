import mongoose, { Schema, Document } from 'mongoose';

export interface ITrade extends Document {
  marketId: string;
  trader: string;
  side: boolean; // true = YES, false = NO
  quantity: number;
  cost: number;
  timestamp: number;
  txDigest: string;
  probabilityAfter: number;
}

const TradeSchema: Schema = new Schema({
  marketId: { type: String, required: true, index: true },
  trader: { type: String, required: true },
  side: { type: Boolean, required: true },
  quantity: { type: Number, required: true },
  cost: { type: Number, required: true },
  timestamp: { type: Number, required: true },
  txDigest: { type: String, required: true },
  probabilityAfter: { type: Number, required: true },
});

TradeSchema.index({ marketId: 1, timestamp: 1 });

export default mongoose.model<ITrade>('Trade', TradeSchema);
