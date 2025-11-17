import { Schema, model, Document } from 'mongoose';

export interface IReward extends Document {
  rewardId: string;
  userAddress: string;
  marketId?: string;
  rewardType: 'liquidity_mining' | 'trading_volume' | 'referral' | 'market_creation' | 'early_adopter';
  amount: number; // Reward amount in SUI (smallest units)
  status: 'pending' | 'claimable' | 'claimed';
  earnedAt: number;
  claimedAt?: number;
  metadata?: {
    volumeTraded?: number;
    liquidityProvided?: number;
    referredUser?: string;
    multiplier?: number;
  };
}

const RewardSchema = new Schema<IReward>({
  rewardId: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },
  userAddress: {
    type: String,
    required: true,
    index: true,
  },
  marketId: {
    type: String,
    index: true,
  },
  rewardType: {
    type: String,
    enum: ['liquidity_mining', 'trading_volume', 'referral', 'market_creation', 'early_adopter'],
    required: true,
    index: true,
  },
  amount: {
    type: Number,
    required: true,
    min: 0,
  },
  status: {
    type: String,
    enum: ['pending', 'claimable', 'claimed'],
    default: 'pending',
    index: true,
  },
  earnedAt: {
    type: Number,
    required: true,
    default: Date.now,
  },
  claimedAt: {
    type: Number,
  },
  metadata: {
    type: Schema.Types.Mixed,
  },
});

// Compound indexes for efficient queries
RewardSchema.index({ userAddress: 1, status: 1 });
RewardSchema.index({ rewardType: 1, earnedAt: -1 });

const Reward = model<IReward>('Reward', RewardSchema);

export default Reward;
