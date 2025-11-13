import express from 'express';
import UserStats from '../models/UserStats';
import MarketStats from '../models/MarketStats';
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
      stats = {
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
      } as any;
    }

    res.json(stats);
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

export default router;
