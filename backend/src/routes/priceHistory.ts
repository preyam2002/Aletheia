import express from 'express';
import { PriceHistory } from '../models/PriceHistory';
import Market from '../models/Market';
import Trade from '../models/Trade';
import type { ITrade } from '../models/Trade';
import ProbabilitySnapshot from '../models/ProbabilitySnapshot';

const router = express.Router();

// Get price history for a specific market
router.get('/:marketId', async (req, res) => {
  try {
    const { marketId } = req.params;
    const { range = '7d', interval: _interval = '1h' } = req.query;

    // Calculate start time based on range
    const now = new Date();
    let startTime = new Date();

    switch (range) {
      case '1d':
        startTime.setDate(now.getDate() - 1);
        break;
      case '7d':
        startTime.setDate(now.getDate() - 7);
        break;
      case '30d':
        startTime.setDate(now.getDate() - 30);
        break;
      case '90d':
        startTime.setDate(now.getDate() - 90);
        break;
      case 'all':
        startTime = new Date(0); // Beginning of time
        break;
      default:
        startTime.setDate(now.getDate() - 7);
    }

    const priceData = await PriceHistory.find({
      marketId,
      timestamp: { $gte: startTime },
    })
      .sort({ timestamp: 1 })
      .lean();

    // If no historical data, create a snapshot from current market
    if (priceData.length === 0) {
      const [market, latestProb] = await Promise.all([
        Market.findOne({ marketId }).lean(),
        ProbabilitySnapshot.findOne({ marketId })
          .sort({ timestamp: -1 })
          .lean(),
      ]);
      if (market && latestProb) {
        const snapshot = {
          marketId,
          probabilityYes: latestProb.probabilityYes,
          probabilityNo: 10000 - latestProb.probabilityYes,
          volume24h: 0,
          trades24h: 0,
          liquidity: market.liquidityParam || 0,
          timestamp: market.createdAt || new Date(),
        };
        return res.json([snapshot]);
      }
    }

    res.json(priceData);
  } catch (error) {
    console.error('Error fetching price history:', error);
    res.status(500).json({ error: 'Failed to fetch price history' });
  }
});

// Record price snapshot (called periodically by indexer or cron job)
router.post('/snapshot/:marketId', async (req, res) => {
  try {
    const { marketId } = req.params;

    const market = await Market.findOne({ marketId }).lean();
    if (!market) {
      return res.status(404).json({ error: 'Market not found' });
    }

    // Calculate 24h volume and trades
    const oneDayAgo = new Date();
    oneDayAgo.setDate(oneDayAgo.getDate() - 1);

    const recentTrades = await Trade.find({
      marketId,
      timestamp: { $gte: oneDayAgo },
    }).lean();

    const volume24h = recentTrades.reduce((sum: number, trade) => sum + (trade.cost || 0), 0);
    const trades24h = recentTrades.length;

    // Get latest probability
    const latestProb = await ProbabilitySnapshot.findOne({ marketId })
      .sort({ timestamp: -1 })
      .lean();

    if (!latestProb) {
      return res.status(404).json({ error: 'No probability data found for market' });
    }

    const snapshot = new PriceHistory({
      marketId,
      probabilityYes: latestProb.probabilityYes,
      probabilityNo: 10000 - latestProb.probabilityYes,
      volume24h,
      trades24h,
      liquidity: market.liquidityParam || 0,
      timestamp: new Date(),
    });

    await snapshot.save();

    res.json({ message: 'Snapshot recorded', snapshot });
  } catch (error) {
    console.error('Error recording snapshot:', error);
    res.status(500).json({ error: 'Failed to record snapshot' });
  }
});

// Bulk snapshot all active markets (cron job endpoint)
router.post('/snapshot-all', async (req, res) => {
  try {
    const now = Date.now();
    const markets = await Market.find({
      isResolved: false,
      closeTime: { $gt: now },
    }).lean();

    const snapshots = [];
    for (const market of markets) {
      const oneDayAgo = new Date();
      oneDayAgo.setDate(oneDayAgo.getDate() - 1);

      const [recentTrades, latestProb] = await Promise.all([
        Trade.find({
          marketId: market.marketId,
          timestamp: { $gte: oneDayAgo.getTime() },
        }).lean(),
        ProbabilitySnapshot.findOne({ marketId: market.marketId })
          .sort({ timestamp: -1 })
          .lean(),
      ]);

      if (!latestProb) continue;

      const volume24h = recentTrades.reduce((sum: number, trade) => sum + (trade.cost || 0), 0);
      const trades24h = recentTrades.length;

      const snapshot = new PriceHistory({
        marketId: market.marketId,
        probabilityYes: latestProb.probabilityYes,
        probabilityNo: 10000 - latestProb.probabilityYes,
        volume24h,
        trades24h,
        liquidity: market.liquidityParam || 0,
        timestamp: new Date(),
      });

      await snapshot.save();
      snapshots.push(snapshot);
    }

    res.json({
      message: 'All snapshots recorded',
      count: snapshots.length,
    });
  } catch (error) {
    console.error('Error recording snapshots:', error);
    res.status(500).json({ error: 'Failed to record snapshots' });
  }
});

export default router;
