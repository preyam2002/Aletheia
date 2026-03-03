import mongoose, { Schema, Document } from 'mongoose';

export interface IMarketStats extends Document {
  marketId: string;
  totalVolume: number; // Total SUI traded
  totalTrades: number; // Number of trades
  uniqueTraders: number; // Number of unique traders

  // Legacy binary market fields (kept for backward compatibility)
  volumeYes: number; // Volume on YES side (outcome 0)
  volumeNo: number; // Volume on NO side (outcome 1)
  tradesYes: number; // Number of YES trades (outcome 0)
  tradesNo: number; // Number of NO trades (outcome 1)

  // Multi-outcome market fields
  volumeByOutcome?: Map<string, number>; // outcome_index -> volume
  tradesByOutcome?: Map<string, number>; // outcome_index -> trade_count

  averageTradeSize: number; // Average trade size in SUI
  largestTrade: number; // Largest single trade
  volume24h: number; // Volume in last 24 hours
  trades24h: number; // Trades in last 24 hours
  volumeChange24h: number; // % change in volume
  priceChange24h: number; // % change in probability
  lastTradeTimestamp: number;
  lastUpdated: number;
}

const MarketStatsSchema: Schema = new Schema({
  marketId: { type: String, required: true, unique: true, index: true },
  totalVolume: { type: Number, default: 0, index: true }, // Index for sorting by volume
  totalTrades: { type: Number, default: 0 },
  uniqueTraders: { type: Number, default: 0 },

  // Legacy binary fields
  volumeYes: { type: Number, default: 0 },
  volumeNo: { type: Number, default: 0 },
  tradesYes: { type: Number, default: 0 },
  tradesNo: { type: Number, default: 0 },

  // Multi-outcome fields
  volumeByOutcome: { type: Map, of: Number, default: () => new Map() },
  tradesByOutcome: { type: Map, of: Number, default: () => new Map() },

  averageTradeSize: { type: Number, default: 0 },
  largestTrade: { type: Number, default: 0 },
  volume24h: { type: Number, default: 0 },
  trades24h: { type: Number, default: 0 },
  volumeChange24h: { type: Number, default: 0 },
  priceChange24h: { type: Number, default: 0 },
  lastTradeTimestamp: { type: Number, default: 0 },
  lastUpdated: { type: Number, default: Date.now },
});

export default mongoose.model<IMarketStats>('MarketStats', MarketStatsSchema);
