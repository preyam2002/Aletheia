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
  category?: string; // politics, crypto, sports, entertainment, science, world, other
  privacyMode?: string; // public, anonymous, private, tee_compute
  sealEnabled?: boolean; // Use SEAL encryption
  nautilusEnabled?: boolean; // Use Nautilus TEE
  anonymizeTraders?: boolean; // Hide trader identities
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
    enum: ['politics', 'crypto', 'sports', 'entertainment', 'science', 'world', 'other'],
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
});

export default mongoose.model<IMarket>('Market', MarketSchema);
