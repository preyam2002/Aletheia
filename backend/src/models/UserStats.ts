import mongoose, { Schema, Document } from 'mongoose';

export interface IUserStats extends Document {
  userAddress: string;
  totalTrades: number;
  totalVolume: number; // Total SUI traded
  totalProfit: number; // Total profit/loss in SUI
  marketsTraded: number; // Number of unique markets
  marketsWon: number; // Number of markets where user profited
  marketsLost: number; // Number of markets where user lost
  winRate: number; // Percentage of profitable markets
  averageReturn: number; // Average return percentage
  bestTrade: {
    marketId: string;
    profit: number;
    timestamp: number;
  };
  worstTrade: {
    marketId: string;
    loss: number;
    timestamp: number;
  };
  categoryBreakdown: {
    category: string;
    trades: number;
    volume: number;
    profit: number;
  }[];
  lastUpdated: number;
}

const UserStatsSchema: Schema = new Schema({
  userAddress: { type: String, required: true, unique: true, index: true },
  totalTrades: { type: Number, default: 0 },
  totalVolume: { type: Number, default: 0 },
  totalProfit: { type: Number, default: 0 },
  marketsTraded: { type: Number, default: 0 },
  marketsWon: { type: Number, default: 0 },
  marketsLost: { type: Number, default: 0 },
  winRate: { type: Number, default: 0 },
  averageReturn: { type: Number, default: 0 },
  bestTrade: {
    marketId: { type: String },
    profit: { type: Number },
    timestamp: { type: Number },
  },
  worstTrade: {
    marketId: { type: String },
    loss: { type: Number },
    timestamp: { type: Number },
  },
  categoryBreakdown: [
    {
      category: { type: String },
      trades: { type: Number, default: 0 },
      volume: { type: Number, default: 0 },
      profit: { type: Number, default: 0 },
    },
  ],
  lastUpdated: { type: Number, default: Date.now },
});

export default mongoose.model<IUserStats>('UserStats', UserStatsSchema);
