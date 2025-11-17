import { Schema, model, Document } from 'mongoose';

export interface ILimitOrder extends Document {
  orderId: string;
  marketId: string;
  userAddress: string;
  outcome: 'yes' | 'no';
  limitPrice: number; // In basis points (0-10000)
  amount: number; // Amount in SUI (in smallest units)
  orderType: 'buy' | 'sell';
  status: 'active' | 'filled' | 'partially_filled' | 'cancelled' | 'expired';
  filledAmount: number;
  createdAt: number;
  expiresAt: number;
  lastUpdated: number;
}

const LimitOrderSchema = new Schema<ILimitOrder>({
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
  outcome: {
    type: String,
    enum: ['yes', 'no'],
    required: true,
  },
  limitPrice: {
    type: Number,
    required: true,
    min: 0,
    max: 10000,
  },
  amount: {
    type: Number,
    required: true,
    min: 0,
  },
  orderType: {
    type: String,
    enum: ['buy', 'sell'],
    required: true,
  },
  status: {
    type: String,
    enum: ['active', 'filled', 'partially_filled', 'cancelled', 'expired'],
    default: 'active',
    index: true,
  },
  filledAmount: {
    type: Number,
    default: 0,
    min: 0,
  },
  createdAt: {
    type: Number,
    required: true,
    default: Date.now,
  },
  expiresAt: {
    type: Number,
    required: true,
  },
  lastUpdated: {
    type: Number,
    default: Date.now,
  },
});

// Compound indexes for efficient queries
LimitOrderSchema.index({ marketId: 1, status: 1, limitPrice: 1 });
LimitOrderSchema.index({ userAddress: 1, status: 1 });
LimitOrderSchema.index({ status: 1, expiresAt: 1 });

const LimitOrder = model<ILimitOrder>('LimitOrder', LimitOrderSchema);

export default LimitOrder;
