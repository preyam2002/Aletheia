import express from 'express';
import UserStats from '../models/UserStats';
import type { IUserStats } from '../models/UserStats';
import MarketStats from '../models/MarketStats';
import Trade from '../models/Trade';
import {
  getLeaderboard,
  getTopMarketsByVolume,
  getTrendingMarkets,
} from '../services/analyticsService';

const router = express.Router();

// Get user statistics
router.get('/user/:address', async (req, res) => {
  try {
    const { address } = req.params;
    let stats = await UserStats.findOne({ userAddress: address });

    if (!stats) {
      // Return default stats for new users
      const defaultStats = {
        userAddress: address,
        totalTrades: 0,
        totalVolume: 0,
        totalProfit: 0,
        marketsTraded: 0,
        marketsWon: 0,
        marketsLost: 0,
        winRate: 0,
        averageReturn: 0,
        categoryBreakdown: [],
        lastUpdated: Date.now(),
      };
      return res.json(defaultStats);
    }

    res.json(stats.toObject ? stats.toObject() : stats);
  } catch (error) {
    console.error('Error fetching user stats:', error);
    res.status(500).json({ error: 'Failed to fetch user statistics' });
  }
});

// Get market statistics
router.get('/market/:marketId', async (req, res) => {
  try {
    const { marketId } = req.params;
    const stats = await MarketStats.findOne({ marketId });

    if (!stats) {
      return res.status(404).json({ error: 'Market statistics not found' });
    }

    res.json(stats);
  } catch (error) {
    console.error('Error fetching market stats:', error);
    res.status(500).json({ error: 'Failed to fetch market statistics' });
  }
});

// Get leaderboard
router.get('/leaderboard', async (req, res) => {
  try {
    const { metric = 'profit', limit = 10 } = req.query;
    const leaderboard = await getLeaderboard(
      metric as 'profit' | 'volume' | 'winRate',
      parseInt(limit as string)
    );

    res.json(leaderboard);
  } catch (error) {
    console.error('Error fetching leaderboard:', error);
    res.status(500).json({ error: 'Failed to fetch leaderboard' });
  }
});

// Get top markets by volume
router.get('/top-markets', async (req, res) => {
  try {
    const { limit = 10 } = req.query;
    const topMarkets = await getTopMarketsByVolume(
      parseInt(limit as string)
    );

    res.json(topMarkets);
  } catch (error) {
    console.error('Error fetching top markets:', error);
    res.status(500).json({ error: 'Failed to fetch top markets' });
  }
});

// Get trending markets
router.get('/trending', async (req, res) => {
  try {
    const { limit = 10 } = req.query;
    const trendingMarkets = await getTrendingMarkets(
      parseInt(limit as string)
    );

    res.json(trendingMarkets);
  } catch (error) {
    console.error('Error fetching trending markets:', error);
    res.status(500).json({ error: 'Failed to fetch trending markets' });
  }
});

// Get global statistics
router.get('/global', async (req, res) => {
  try {
    // Aggregate global stats
    const userCount = await UserStats.countDocuments();
    const marketCount = await MarketStats.countDocuments();

    const totalVolumeResult = await MarketStats.aggregate([
      {
        $group: {
          _id: null,
          totalVolume: { $sum: '$totalVolume' },
          totalTrades: { $sum: '$totalTrades' },
        },
      },
    ]);

    const volume24hResult = await MarketStats.aggregate([
      {
        $group: {
          _id: null,
          volume24h: { $sum: '$volume24h' },
          trades24h: { $sum: '$trades24h' },
        },
      },
    ]);

    const globalStats = {
      users: userCount,
      markets: marketCount,
      totalVolume: totalVolumeResult[0]?.totalVolume || 0,
      totalTrades: totalVolumeResult[0]?.totalTrades || 0,
      volume24h: volume24hResult[0]?.volume24h || 0,
      trades24h: volume24hResult[0]?.trades24h || 0,
    };

    res.json(globalStats);
  } catch (error) {
    console.error('Error fetching global stats:', error);
    res.status(500).json({ error: 'Failed to fetch global statistics' });
  }
});

// Get chart data for analytics dashboard
router.get('/charts', async (req, res) => {
  try {
    const { address, range = '30d' } = req.query;

    if (!address) {
      return res.status(400).json({ error: 'Address is required' });
    }

    // Calculate time range
    const now = Date.now();
    let startTime = 0;

    switch (range) {
      case '7d':
        startTime = now - (7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        startTime = now - (30 * 24 * 60 * 60 * 1000);
        break;
      case '90d':
        startTime = now - (90 * 24 * 60 * 60 * 1000);
        break;
      case 'all':
      default:
        startTime = 0;
        break;
    }

    // Get user trades
    const trades = await Trade.find({
      trader: address as string,
      timestamp: { $gte: startTime },
    }).sort({ timestamp: 1 }).lean();

    // Generate chart data
    interface ChartDataPoint {
      date: string;
      value: number;
    }
    const profitLoss: ChartDataPoint[] = [];
    const volume: ChartDataPoint[] = [];
    const winRate: ChartDataPoint[] = [];

    // Group trades by day
    const dayMap = new Map<string, {
      profit: number;
      volume: number;
      wins: number;
      total: number;
    }>();

    trades.forEach(trade => {
      const date = new Date(trade.timestamp).toISOString().split('T')[0];

      if (!dayMap.has(date)) {
        dayMap.set(date, { profit: 0, volume: 0, wins: 0, total: 0 });
      }

      const day = dayMap.get(date)!;
      day.volume += trade.cost;
      day.total += 1;

      // Note: Actual profit calculation would require market resolution data
      // For now, we'll use a simplified calculation based on cost
      // This should be replaced with actual profit/loss from resolved markets
    });

    // Convert map to arrays
    let cumulativeProfit = 0;
    dayMap.forEach((data, date) => {
      cumulativeProfit += data.profit;
      profitLoss.push({ date, value: cumulativeProfit });
      volume.push({ date, value: data.volume });

      const rate = data.total > 0 ? (data.wins / data.total) * 100 : 0;
      winRate.push({ date, value: rate });
    });

    res.json({
      profitLoss,
      volume,
      winRate,
    });
  } catch (error) {
    console.error('Error fetching chart data:', error);
    res.status(500).json({ error: 'Failed to fetch chart data' });
  }
});

export default router;
