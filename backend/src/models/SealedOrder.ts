import mongoose, { Schema, Document } from 'mongoose';

export interface ISealedOrder extends Document {
  orderId: string;
  marketId: string;
  userAddress: string;
  encryptedData: string; // Base64 encoded encrypted order data
  encryptionKey: string; // Base64 encoded encryption key
  metadata: {
    encryptedFor: string; // Oracle address
    marketId: string;
    timestamp: number;
    packageId: string;
    id: string;
  };
  revealTime: 'immediate' | 'resolution' | 'never';
  status: 'active' | 'matched' | 'revealed' | 'cancelled' | 'expired';
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
  matchedAt?: Date;
  revealedAt?: Date;
  revealedData?: {
    outcome: 'yes' | 'no';
    limitPrice: number;
    amount: number;
    orderType: 'buy' | 'sell';
  };
}

const SealedOrderSchema = new Schema<ISealedOrder>(
  {
    orderId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    marketId: {
      type: String,
      required: true,
      index: true,
    },
    userAddress: {
      type: String,
      required: true,
      index: true,
    },
    encryptedData: {
      type: String,
      required: true,
    },
    encryptionKey: {
      type: String,
      required: true,
    },
    metadata: {
      encryptedFor: { type: String, required: true },
      marketId: { type: String, required: true },
      timestamp: { type: Number, required: true },
      packageId: { type: String, required: true },
      id: { type: String, required: true },
    },
    revealTime: {
      type: String,
      enum: ['immediate', 'resolution', 'never'],
      required: true,
      default: 'resolution',
    },
    status: {
      type: String,
      enum: ['active', 'matched', 'revealed', 'cancelled', 'expired'],
      required: true,
      default: 'active',
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    matchedAt: {
      type: Date,
    },
    revealedAt: {
      type: Date,
    },
    revealedData: {
      outcome: { type: String, enum: ['yes', 'no'] },
      limitPrice: { type: Number },
      amount: { type: Number },
      orderType: { type: String, enum: ['buy', 'sell'] },
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for efficient queries
SealedOrderSchema.index({ marketId: 1, status: 1, expiresAt: 1 });
SealedOrderSchema.index({ userAddress: 1, status: 1, createdAt: -1 });

export const SealedOrder = mongoose.model<ISealedOrder>('SealedOrder', SealedOrderSchema);
