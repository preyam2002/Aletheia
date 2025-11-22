// Local Market model for oracle service
// This uses the oracle's mongoose instance instead of the backend's
// We only include fields needed for auto-resolution queries

import mongoose, { Schema, Document } from "mongoose";

export interface IMarket extends Document {
  marketId: string;
  statement: string;
  creator: string;
  createdAt: number;
  closeTime: number;
  resolveTime: number;
  walrusCid: string;
  liquidityParam: number;
  initialFunding?: number;
  isResolved: boolean;
  finalProbability?: number;
  hasEarlyResolutionRequest?: boolean;
  earlyResolutionRequestedAt?: number;
  earlyResolutionRequester?: string;
  earlyResolutionSealUrl?: string;
  resolutionRequestedAt?: number;
  category?: string;
  privacyMode?: string;
  sealEnabled?: boolean;
  nautilusEnabled?: boolean;
  anonymizeTraders?: boolean;
  keyServers?: string[];
  publicKeys?: string[];
  sealThreshold?: number;
  marketType?: "binary" | "multi-outcome" | "price-prediction" | "yielding";
  outcomes?: string[];
  outcomeCount?: number;
  winningOutcomeIndex?: number;
  asset?: string;
  timeframe?: number;
  currentPrice?: number;
  yieldEnabled?: boolean;
  duration?: number;
  totalYieldDistributed?: number;
  estimatedYield?: number;
  outcome?: boolean;
  endTime?: number;
  currentProbability?: number;
  totalVolume?: number;
  description?: string;
  qYes?: number;
  qNo?: number;
  totalFeesPaid?: number;
}

const MarketSchema: Schema = new Schema({
  marketId: { type: String, required: true, unique: true, index: true },
  statement: { type: String, required: true },
  creator: { type: String, required: true },
  createdAt: { type: Number, required: true },
  closeTime: { type: Number, required: true },
  resolveTime: { type: Number, required: true },
  walrusCid: { type: String, required: true },
  liquidityParam: { type: Number, required: true },
  initialFunding: { type: Number },
  isResolved: { type: Boolean, default: false },
  finalProbability: { type: Number },
  hasEarlyResolutionRequest: { type: Boolean, default: false },
  earlyResolutionRequestedAt: { type: Number },
  earlyResolutionRequester: { type: String },
  earlyResolutionSealUrl: { type: String },
  resolutionRequestedAt: { type: Number },
  category: {
    type: String,
    default: "other",
    index: true,
  },
  privacyMode: {
    type: String,
    enum: ["public", "anonymous", "private", "tee_compute"],
    default: "public",
    index: true,
  },
  sealEnabled: { type: Boolean, default: false },
  nautilusEnabled: { type: Boolean, default: false },
  anonymizeTraders: { type: Boolean, default: false },
  keyServers: { type: [String] },
  publicKeys: { type: [String] },
  sealThreshold: { type: Number },
  marketType: {
    type: String,
    enum: ["binary", "multi-outcome", "price-prediction", "yielding"],
    default: "binary",
    index: true,
  },
  outcomes: { type: [String] },
  outcomeCount: { type: Number },
  winningOutcomeIndex: { type: Number },
  asset: { type: String, index: true },
  timeframe: { type: Number },
  currentPrice: { type: Number },
  yieldEnabled: { type: Boolean, default: false },
  duration: { type: Number },
  totalYieldDistributed: { type: Number },
  estimatedYield: { type: Number },
  outcome: { type: Boolean },
  endTime: { type: Number },
  currentProbability: { type: Number },
  totalVolume: { type: Number, default: 0 },
  description: { type: String },
  qYes: { type: Number, default: 0 },
  qNo: { type: Number, default: 0 },
  totalFeesPaid: { type: Number, default: 0 },
});

// Use the oracle's mongoose instance to create the model
// Check if model already exists to avoid OverwriteModelError
export default mongoose.models.Market || mongoose.model<IMarket>("Market", MarketSchema);
