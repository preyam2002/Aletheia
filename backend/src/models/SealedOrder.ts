import mongoose, { Schema, Document } from 'mongoose';

export interface IOracleEncryption {
  oracleAddress: string;
  oracleName: string;
  encryptedData: string; // Base64 encoded encrypted order data for this oracle
  encryptionKey: string; // Base64 encoded encryption key for this oracle
  metadata: {
    encryptedFor: string;
    marketId: string;
    timestamp: number;
    packageId: string;
    id: string;
  };
}

export interface ISealedOrder extends Document {
  orderId: string;
  marketId: string;
  userAddress: string;
  // Multi-oracle support: array of encrypted versions
  oracleEncryptions: IOracleEncryption[];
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
  // Track which oracle revealed it
  revealedBy?: {
    oracleAddress: string;
    oracleName: string;
  };
}

const OracleEncryptionSchema = new Schema<IOracleEncryption>({
  oracleAddress: { type: String, required: true },
  oracleName: { type: String, required: true },
  encryptedData: { type: String, required: true },
  encryptionKey: { type: String, required: true },
  metadata: {
    encryptedFor: { type: String, required: true },
    marketId: { type: String, required: true },
    timestamp: { type: Number, required: true },
    packageId: { type: String, required: true },
    id: { type: String, required: true },
  },
});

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
    oracleEncryptions: {
      type: [OracleEncryptionSchema],
      required: true,
      validate: {
        validator: function (v: IOracleEncryption[]) {
          return v && v.length > 0;
        },
        message: 'At least one oracle encryption is required',
      },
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
    revealedBy: {
      oracleAddress: String,
      oracleName: String,
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for efficient queries
SealedOrderSchema.index({ marketId: 1, status: 1, expiresAt: 1 });
SealedOrderSchema.index({ userAddress: 1, status: 1, createdAt: -1 });
SealedOrderSchema.index({ 'oracleEncryptions.oracleAddress': 1 });

export const SealedOrder = mongoose.model<ISealedOrder>('SealedOrder', SealedOrderSchema);
