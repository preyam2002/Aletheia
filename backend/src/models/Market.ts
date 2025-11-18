import mongoose, { Schema, Document } from 'mongoose';

export interface IMarket extends Document {
  marketId: string;
  statement: string;
  creator: string;
  createdAt: number;
  closeTime: number;
  resolveTime: number;
  walrusCid: string;
  liquidityParam: number;
  maxLoss: number;
  isResolved: boolean;
  outcome?: boolean;
  finalProbability?: number;
  hasEarlyResolutionRequest?: boolean;
  earlyResolutionRequestedAt?: number;
  earlyResolutionRequester?: string;
  earlyResolutionSealUrl?: string;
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
  marketType?: 'binary' | 'multi-outcome' | 'price-prediction' | 'yielding';
  outcomes?: string[]; // List of outcome options (for multi-outcome)
  outcomeCount?: number; // Number of outcomes
  winningOutcomeIndex?: number; // Index of winning outcome (for resolved multi-outcome)

  // Price prediction fields
  asset?: string; // BTC, ETH, SUI, SOL
  timeframe?: number; // Timeframe in milliseconds
  currentPrice?: number; // Current price when market was created

  // Yielding market fields
  yieldEnabled?: boolean; // Whether bets earn yield
  duration?: number; // Market duration in days
  totalYieldDistributed?: number; // Total yield distributed to users
  estimatedYield?: number; // Estimated APR for the market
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
  maxLoss: { type: Number, required: true },
  isResolved: { type: Boolean, default: false },
  outcome: { type: Boolean },
  finalProbability: { type: Number },
  hasEarlyResolutionRequest: { type: Boolean, default: false },
  earlyResolutionRequestedAt: { type: Number },
  earlyResolutionRequester: { type: String },
  earlyResolutionSealUrl: { type: String },
  category: {
    type: String,
    default: 'other',
    index: true, // Index for efficient category filtering
  },
  privacyMode: {
    type: String,
    enum: ['public', 'anonymous', 'private', 'tee_compute'],
    default: 'public',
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
    enum: ['binary', 'multi-outcome', 'price-prediction', 'yielding'],
    default: 'binary',
    index: true,
  },
  outcomes: { type: [String] }, // Array of outcome strings
  outcomeCount: { type: Number },
  winningOutcomeIndex: { type: Number },

  // Price prediction fields
  asset: { type: String, index: true }, // For filtering price prediction markets
  timeframe: { type: Number },
  currentPrice: { type: Number },

  // Yielding market fields
  yieldEnabled: { type: Boolean, default: false },
  duration: { type: Number }, // Market duration in days
  totalYieldDistributed: { type: Number },
  estimatedYield: { type: Number }, // APR in percentage
});

export default mongoose.model<IMarket>('Market', MarketSchema);
