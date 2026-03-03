import MarketStats from '../models/MarketStats';
import UserStats from '../models/UserStats';
import Trade from '../models/Trade';
import Market from '../models/Market';

/**
 * Update market statistics after a trade
 * Supports both binary markets (side: boolean) and multi-outcome markets (outcomeIndex: number)
 */
export async function updateMarketStats(
  marketId: string,
  trader: string,
  outcomeIndexOrSide: number | boolean, // outcome_index for multi-outcome, boolean for binary
  cost: number,
  timestamp: number
): Promise<void> {
  try {
    let stats = await MarketStats.findOne({ marketId });

    if (!stats) {
      stats = new MarketStats({ marketId });
    }

    // Ensure cost is a valid number
    const numericCost = Number(cost);
    if (isNaN(numericCost) || !isFinite(numericCost) || numericCost < 0) {
      console.error(`Invalid cost value for market stats: ${cost}`);
      return;
    }

    // Normalize to outcome index
    const outcomeIndex = typeof outcomeIndexOrSide === 'boolean'
      ? (outcomeIndexOrSide ? 0 : 1)  // true = 0 (YES), false = 1 (NO)
      : outcomeIndexOrSide;

    // Ensure totalVolume is a valid number (handle Infinity, NaN, or string values)
    const currentVolume = Number(stats.totalVolume);
    const safeVolume = (isNaN(currentVolume) || !isFinite(currentVolume)) ? 0 : currentVolume;

    // Update totals
    stats.totalVolume = safeVolume + numericCost;
    stats.totalTrades += 1;
    stats.lastTradeTimestamp = timestamp;

    // Update legacy binary fields for backward compatibility
    if (outcomeIndex === 0) {
      const currentVolumeYes = Number(stats.volumeYes);
      const safeVolumeYes = (isNaN(currentVolumeYes) || !isFinite(currentVolumeYes)) ? 0 : currentVolumeYes;
      stats.volumeYes = safeVolumeYes + numericCost;
      stats.tradesYes += 1;
    } else if (outcomeIndex === 1) {
      const currentVolumeNo = Number(stats.volumeNo);
      const safeVolumeNo = (isNaN(currentVolumeNo) || !isFinite(currentVolumeNo)) ? 0 : currentVolumeNo;
      stats.volumeNo = safeVolumeNo + numericCost;
      stats.tradesNo += 1;
    }

    // Update per-outcome fields (for all markets including multi-outcome)
    if (!stats.volumeByOutcome) {
      stats.volumeByOutcome = new Map();
    }
    if (!stats.tradesByOutcome) {
      stats.tradesByOutcome = new Map();
    }

    const outcomeKey = outcomeIndex.toString();
    const currentOutcomeVolume = stats.volumeByOutcome.get(outcomeKey) || 0;
    const currentOutcomeTrades = stats.tradesByOutcome.get(outcomeKey) || 0;

    stats.volumeByOutcome.set(outcomeKey, currentOutcomeVolume + numericCost);
    stats.tradesByOutcome.set(outcomeKey, currentOutcomeTrades + 1);

    // Update average trade size
    stats.averageTradeSize = stats.totalVolume / stats.totalTrades;

    // Update largest trade
    if (cost > stats.largestTrade) {
      stats.largestTrade = cost;
    }

    // Count unique traders
    const uniqueTraders = await Trade.distinct('trader', { marketId });
    stats.uniqueTraders = uniqueTraders.length;

    // Calculate 24h stats
    const oneDayAgo = timestamp - 24 * 60 * 60 * 1000;
    const trades24h = await Trade.find({
      marketId,
      timestamp: { $gte: oneDayAgo },
    });

    stats.trades24h = trades24h.length;
    stats.volume24h = trades24h.reduce((sum, t) => sum + t.cost, 0);

    // Calculate volume change (compare to previous 24h)
    const twoDaysAgo = timestamp - 48 * 60 * 60 * 1000;
    const tradesPrevious24h = await Trade.find({
      marketId,
      timestamp: { $gte: twoDaysAgo, $lt: oneDayAgo },
    });
    const volumePrevious24h = tradesPrevious24h.reduce(
      (sum, t) => sum + t.cost,
      0
    );

    if (volumePrevious24h > 0) {
      stats.volumeChange24h =
        ((stats.volume24h - volumePrevious24h) / volumePrevious24h) * 100;
    }

    stats.lastUpdated = Date.now();
    await stats.save();

  } catch (error) {
    console.error(`Error updating market stats for ${marketId}:`, error);
  }
}

/**
 * Calculate user P&L for a resolved market
 */
export async function calculateUserPnL(
  userAddress: string,
  marketId: string,
  outcome: boolean,
  yesShares: number,
  noShares: number
): Promise<number> {
  // Calculate cost basis (total spent on this market)
  const userTrades = await Trade.find({
    marketId,
    trader: userAddress,
  });

  const totalCost = userTrades.reduce((sum, t) => sum + t.cost, 0);

  // Calculate winnings
  const winningShares = outcome ? yesShares : noShares;
  const winnings = winningShares; // Each winning share = 1 SUI

  // P&L = Winnings - Cost
  return winnings - totalCost;
}

/**
 * Update user statistics after market resolution
 */
export async function updateUserStatsOnResolution(
  userAddress: string,
  marketId: string,
  pnl: number
): Promise<void> {
  try {
    let stats = await UserStats.findOne({ userAddress });

    if (!stats) {
      stats = new UserStats({
        userAddress,
        categoryBreakdown: [],
      });
    }

    // Update P&L
    stats.totalProfit += pnl;

    // Update win/loss counters
    if (pnl > 0) {
      stats.marketsWon += 1;
    } else if (pnl < 0) {
      stats.marketsLost += 1;
    }

    // Update markets traded (if not already counted)
    const tradedMarkets = await Trade.distinct('marketId', {
      trader: userAddress,
    });
    stats.marketsTraded = tradedMarkets.length;

    // Calculate win rate
    const resolvedMarkets = stats.marketsWon + stats.marketsLost;
    if (resolvedMarkets > 0) {
      stats.winRate = (stats.marketsWon / resolvedMarkets) * 100;
    }

    // Update best/worst trade
    const market = await Market.findOne({ marketId });
    const timestamp = Date.now();

    if (!stats.bestTrade || pnl > stats.bestTrade.profit) {
      stats.bestTrade = {
        marketId,
        profit: pnl,
        timestamp,
      };
    }

    if (!stats.worstTrade || pnl < stats.worstTrade.loss) {
      stats.worstTrade = {
        marketId,
        loss: pnl,
        timestamp,
      };
    }

    // Update category breakdown
    if (market?.category) {
      const categoryIndex = stats.categoryBreakdown.findIndex(
        (c) => c.category === market.category
      );

      if (categoryIndex >= 0) {
        stats.categoryBreakdown[categoryIndex].profit += pnl;
      } else {
        stats.categoryBreakdown.push({
          category: market.category,
          trades: 0,
          volume: 0,
          profit: pnl,
        });
      }
    }

    stats.lastUpdated = Date.now();
    await stats.save();

  } catch (error) {
    console.error(`Error updating user stats for ${userAddress}:`, error);
  }
}

/**
 * Update user stats after a trade
 */
export async function updateUserStatsOnTrade(
  userAddress: string,
  marketId: string,
  cost: number
): Promise<void> {
  try {
    let stats = await UserStats.findOne({ userAddress });

    if (!stats) {
      stats = new UserStats({
        userAddress,
        categoryBreakdown: [],
      });
    }

    // Ensure cost is a valid number
    const numericCost = Number(cost);
    if (isNaN(numericCost) || !isFinite(numericCost) || numericCost < 0) {
      console.error(`Invalid cost value for trade: ${cost}`);
      return;
    }

    // Ensure totalVolume is a valid number (handle Infinity, NaN, or string values)
    const currentVolume = Number(stats.totalVolume);
    const safeVolume = (isNaN(currentVolume) || !isFinite(currentVolume)) ? 0 : currentVolume;

    // Update trade counts
    stats.totalTrades += 1;
    stats.totalVolume = safeVolume + numericCost;

    // Update category breakdown
    const market = await Market.findOne({ marketId });
    if (market?.category) {
      const categoryIndex = stats.categoryBreakdown.findIndex(
        (c) => c.category === market.category
      );

      if (categoryIndex >= 0) {
        stats.categoryBreakdown[categoryIndex].trades += 1;
        // Ensure category volume is a valid number
        const currentCategoryVolume = Number(stats.categoryBreakdown[categoryIndex].volume);
        const safeCategoryVolume = (isNaN(currentCategoryVolume) || !isFinite(currentCategoryVolume)) 
          ? 0 
          : currentCategoryVolume;
        stats.categoryBreakdown[categoryIndex].volume = safeCategoryVolume + numericCost;
      } else {
        stats.categoryBreakdown.push({
          category: market.category,
          trades: 1,
          volume: numericCost,
          profit: 0,
        });
      }
    }

    stats.lastUpdated = Date.now();
    await stats.save();
  } catch (error) {
    console.error(
      `Error updating user stats on trade for ${userAddress}:`,
      error
    );
  }
}

/**
 * Get leaderboard data
 */
export async function getLeaderboard(
  metric: 'profit' | 'volume' | 'winRate' = 'profit',
  limit: number = 10
): Promise<Array<Record<string, unknown>>> {
  const sortField =
    metric === 'profit'
      ? 'totalProfit'
      : metric === 'volume'
      ? 'totalVolume'
      : 'winRate';

  return await UserStats.find({
    totalTrades: { $gte: 5 }, // Minimum 5 trades to qualify
  })
    .sort({ [sortField]: -1 })
    .limit(limit)
    .lean();
}

/**
 * Get top markets by volume
 */
export async function getTopMarketsByVolume(limit: number = 10): Promise<Array<Record<string, unknown>>> {
  return await MarketStats.find()
    .sort({ totalVolume: -1 })
    .limit(limit)
    .lean();
}

/**
 * Get trending markets (by 24h volume)
 */
export async function getTrendingMarkets(limit: number = 10): Promise<Array<Record<string, unknown>>> {
  return await MarketStats.find({
    volume24h: { $gt: 0 },
  })
    .sort({ volume24h: -1 })
    .limit(limit)
    .lean();
}
