// Local Trade model for oracle service
// This uses the oracle's mongoose instance instead of the backend's
// Used to find market participants without querying blockchain events

import mongoose, { Schema, Document } from "mongoose";

export interface ITrade extends Document {
  marketId: string;
  trader: string;
  outcomeIndex: number;
  quantity: number;
  cost: number;
  timestamp: number;
  txDigest: string;
  probabilityAfter: number;
  isSell?: boolean;
}

const TradeSchema: Schema = new Schema({
  marketId: { type: String, required: true, index: true },
  trader: { type: String, required: true },
  outcomeIndex: { type: Number, required: true },
  quantity: { type: Number, required: true },
  cost: { type: Number, required: true },
  timestamp: { type: Number, required: true },
  txDigest: { type: String, required: true },
  probabilityAfter: { type: Number, required: true },
  isSell: { type: Boolean, default: false },
});

TradeSchema.index({ marketId: 1, timestamp: 1 });

// Use the oracle's mongoose instance to create the model
// Check if model already exists to avoid OverwriteModelError
export default mongoose.models.Trade || mongoose.model<ITrade>("Trade", TradeSchema);






