import express from 'express';
import Trade from '../models/Trade';
import Market from '../models/Market';

const router = express.Router();

interface UserStats {
  address: string;
  totalTrades: number;
  totalVolume: number;
  marketsParticipated: number;
  totalProfit: number;
  winRate: number;
  avgTradeSize: number;
  rank: number;
}

// Get global leaderboard
router.get('/global', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit as string) || 100;
    const sortBy = (req.query.sortBy as string) || 'volume'; // volume, trades, profit, winRate

    // Aggregate user statistics
    const userStats = await Trade.aggregate([
      {
        $group: {
          _id: '$trader',
          totalTrades: { $sum: 1 },
          totalVolume: { $sum: '$cost' },
          marketsParticipated: { $addToSet: '$marketId' },
        },
      },
      {
        $project: {
          address: '$_id',
          totalTrades: 1,
          totalVolume: 1,
          marketsParticipated: { $size: '$marketsParticipated' },
          avgTradeSize: {
            $cond: {
              if: { $gt: ['$totalTrades', 0] },
              then: { $divide: ['$totalVolume', '$totalTrades'] },
              else: 0,
            },
          },
        },
      },
      {
        $sort:
          sortBy === 'trades'
            ? { totalTrades: -1 }
            : sortBy === 'markets'
            ? { marketsParticipated: -1 }
            : { totalVolume: -1 }, // default to volume
      },
      { $limit: limit },
    ]);

    // Add ranks
    const leaderboard = userStats.map((user, index) => ({
      ...user,
      rank: index + 1,
      totalProfit: 0, // TODO: Calculate from resolved markets
      winRate: 0, // TODO: Calculate from resolved markets
    }));

    res.json(leaderboard);
  } catch (error) {
    console.error('Error fetching leaderboard:', error);
    res.status(500).json({ error: 'Failed to fetch leaderboard' });
  }
});

// Get user profile stats
router.get('/user/:address', async (req, res) => {
  try {
    const { address } = req.params;

    // Get user's trades
    const trades = await Trade.find({ trader: address });

    if (trades.length === 0) {
      return res.json({
        address,
        totalTrades: 0,
        totalVolume: 0,
        marketsParticipated: 0,
        totalProfit: 0,
        winRate: 0,
        avgTradeSize: 0,
        rank: null,
        recentTrades: [],
        badges: [],
      });
    }

    // Calculate stats
    const totalTrades = trades.length;
    const totalVolume = trades.reduce((sum, t) => sum + t.cost, 0);
    const uniqueMarkets = [...new Set(trades.map((t) => t.marketId))];
    const marketsParticipated = uniqueMarkets.length;
    const avgTradeSize = totalVolume / totalTrades;

    // Get recent trades with market details
    const recentTrades = await Promise.all(
      trades
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, 10)
        .map(async (trade) => {
          const market = await Market.findOne({ marketId: trade.marketId });
          return {
            ...trade.toObject(),
            marketStatement: market?.statement || 'Unknown',
            marketCategory: market?.category || 'other',
          };
        })
    );

    // Calculate badges
    const badges = [];
    if (totalTrades >= 100) badges.push({ name: 'Veteran Trader', icon: '🎖️' });
    if (totalTrades >= 10) badges.push({ name: 'Active Trader', icon: '⚡' });
    if (marketsParticipated >= 50) badges.push({ name: 'Explorer', icon: '🗺️' });
    if (totalVolume >= 1000000000000) badges.push({ name: 'Whale', icon: '🐋' }); // 1000 SUI

    // Get user's rank
    const allUsers = await Trade.aggregate([
      {
        $group: {
          _id: '$trader',
          totalVolume: { $sum: '$cost' },
        },
      },
      { $sort: { totalVolume: -1 } },
    ]);

    const rank = allUsers.findIndex((u) => u._id === address) + 1;

    res.json({
      address,
      totalTrades,
      totalVolume,
      marketsParticipated,
      totalProfit: 0, // TODO: Calculate from resolved markets
      winRate: 0, // TODO: Calculate from resolved markets
      avgTradeSize,
      rank: rank || null,
      recentTrades,
      badges,
    });
  } catch (error) {
    console.error('Error fetching user stats:', error);
    res.status(500).json({ error: 'Failed to fetch user stats' });
  }
});

// Get top traders in last 24h
router.get('/trending-traders', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit as string) || 10;
    const hoursAgo = 24;
    const cutoffTime = Date.now() - hoursAgo * 60 * 60 * 1000;

    const trendingTraders = await Trade.aggregate([
      { $match: { timestamp: { $gte: cutoffTime } } },
      {
        $group: {
          _id: '$trader',
          tradeCount: { $sum: 1 },
          volume: { $sum: '$cost' },
        },
      },
      { $sort: { volume: -1 } },
      { $limit: limit },
      {
        $project: {
          address: '$_id',
          tradeCount24h: '$tradeCount',
          volume24h: '$volume',
        },
      },
    ]);

    res.json(trendingTraders);
  } catch (error) {
    console.error('Error fetching trending traders:', error);
    res.status(500).json({ error: 'Failed to fetch trending traders' });
  }
});

// Get category-specific leaderboard
router.get('/category/:category', async (req, res) => {
  try {
    const { category } = req.params;
    const limit = parseInt(req.query.limit as string) || 50;

    // Get markets in this category
    const markets = await Market.find({ category });
    const marketIds = markets.map((m) => m.marketId);

    // Get traders in these markets
    const categoryLeaderboard = await Trade.aggregate([
      { $match: { marketId: { $in: marketIds } } },
      {
        $group: {
          _id: '$trader',
          totalTrades: { $sum: 1 },
          totalVolume: { $sum: '$cost' },
        },
      },
      { $sort: { totalVolume: -1 } },
      { $limit: limit },
      {
        $project: {
          address: '$_id',
          totalTrades: 1,
          totalVolume: 1,
        },
      },
    ]);

    // Add ranks
    const leaderboard = categoryLeaderboard.map((user, index) => ({
      ...user,
      rank: index + 1,
      category,
    }));

    res.json(leaderboard);
  } catch (error) {
    console.error('Error fetching category leaderboard:', error);
    res.status(500).json({ error: 'Failed to fetch category leaderboard' });
  }
});

export default router;
