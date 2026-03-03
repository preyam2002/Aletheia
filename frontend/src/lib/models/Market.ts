import mongoose, { Schema, Document } from "mongoose";
import type { ITrade } from "./Trade";
import type { IPosition } from "./Position";

export interface IMarket extends Document {
  marketId: string;
  statement: string;
  creator: string;
  createdAt: number;
  closeTime: number;
  resolveTime: number;
  walrusCid: string;
  liquidityParam: number;
  initialFunding?: number; // Initial funding amount
  isResolved: boolean;
  finalProbability?: number;
  hasEarlyResolutionRequest?: boolean;
  earlyResolutionRequestedAt?: number;
  earlyResolutionRequester?: string;
  earlyResolutionSealUrl?: string;
  resolutionRequestedAt?: number; // Timestamp when resolution was requested (prevents duplicate requests)
  category?: string; // Any category string value
  privacyMode?: string; // public, anonymous, private, tee_compute
  sealEnabled?: boolean; // Use SEAL encryption
  nautilusEnabled?: boolean; // Use Nautilus TEE
  anonymizeTraders?: boolean; // Hide trader identities

  // SEAL configuration (for private markets)
  keyServers?: string[]; // SEAL key server addresses
  publicKeys?: string[]; // Base64-encoded public keys for each key server
  sealThreshold?: number; // Number of key servers required for decryption (e.g., 2 out of 3)

  // Multi-outcome market fields
  marketType?: "binary" | "multi-outcome" | "price-prediction" | "yielding";
  outcomes?: string[]; // List of outcome options (for multi-outcome)
  outcomeCount?: number; // Number of outcomes
  winningOutcomeIndex?: number; // Index of winning outcome (for resolved multi-outcome)

  // Media verification fields
  mediaBlobId?: string; // Walrus CID of media file (image/video)
  metadataBlobId?: string; // Walrus CID of metadata JSON
  mediaType?: string; // MIME type of media file

  // Price prediction fields
  asset?: string; // BTC, ETH, SUI, SOL
  timeframe?: number; // Timeframe in milliseconds
  currentPrice?: number; // Current price when market was created

  // Yielding market fields
  yieldEnabled?: boolean; // Whether bets earn yield
  duration?: number; // Market duration in days
  totalYieldDistributed?: number; // Total yield distributed to users
  estimatedYield?: number; // Estimated APR for the market

  // Additional market state fields
  outcome?: boolean; // Binary outcome (true = YES, false = NO) - for backward compatibility
  endTime?: number; // Market end time (alias for closeTime)
  currentProbability?: number; // Current probability of YES outcome (0-1)
  totalVolume?: number; // Total trading volume
  description?: string; // Market description
  qYes?: number; // Current quantity of YES shares
  qNo?: number; // Current quantity of NO shares
  trades?: Array<Partial<Omit<ITrade, keyof Document>>>; // Array of trades (for sealed markets, may be hidden)
  positions?: Array<Partial<Omit<IPosition, keyof Document>>>; // Array of user positions
  totalFeesPaid?: number; // Total fees paid in the market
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
  initialFunding: { type: Number }, // Initial funding amount
  isResolved: { type: Boolean, default: false },
  finalProbability: { type: Number },
  hasEarlyResolutionRequest: { type: Boolean, default: false },
  earlyResolutionRequestedAt: { type: Number },
  earlyResolutionRequester: { type: String },
  earlyResolutionSealUrl: { type: String },
  resolutionRequestedAt: { type: Number }, // Timestamp when resolution was requested
  category: {
    type: String,
    default: "other",
    index: true, // Index for efficient category filtering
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

  // SEAL configuration
  keyServers: { type: [String] },
  publicKeys: { type: [String] },
  sealThreshold: { type: Number },

  // Multi-outcome market fields
  marketType: {
    type: String,
    enum: ["binary", "multi-outcome", "price-prediction", "yielding"],
    default: "binary",
    index: true,
  },
  outcomes: { type: [String] }, // Array of outcome strings
  outcomeCount: { type: Number },
  winningOutcomeIndex: { type: Number },

  // Media verification fields
  mediaBlobId: { type: String }, // Walrus CID of media file
  metadataBlobId: { type: String }, // Walrus CID of metadata JSON
  mediaType: { type: String }, // MIME type of media file

  // Price prediction fields
  asset: { type: String, index: true }, // For filtering price prediction markets
  timeframe: { type: Number },
  currentPrice: { type: Number },

  // Yielding market fields
  yieldEnabled: { type: Boolean, default: false },
  duration: { type: Number }, // Market duration in days
  totalYieldDistributed: { type: Number },
  estimatedYield: { type: Number }, // APR in percentage

  // Additional market state fields
  outcome: { type: Boolean }, // Binary outcome (for backward compatibility)
  endTime: { type: Number }, // Market end time (alias for closeTime)
  currentProbability: { type: Number }, // Current probability of YES outcome (0-1)
  totalVolume: { type: Number, default: 0 }, // Total trading volume
  description: { type: String }, // Market description
  qYes: { type: Number, default: 0 }, // Current quantity of YES shares
  qNo: { type: Number, default: 0 }, // Current quantity of NO shares
  trades: { type: [Schema.Types.Mixed] }, // Array of trades
  positions: { type: [Schema.Types.Mixed] }, // Array of user positions
  totalFeesPaid: { type: Number, default: 0 }, // Total fees paid
});

export default mongoose.model<IMarket>("Market", MarketSchema);
