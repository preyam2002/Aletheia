import express from 'express';
import Market from '../models/Market';
import Trade from '../models/Trade';
import ProbabilitySnapshot from '../models/ProbabilitySnapshot';

const router = express.Router();

// Get all markets (with optional category filter)
router.get('/', async (req, res) => {
  try {
    const { category } = req.query;

    // Build query
    const query: any = {};
    if (category && category !== 'all') {
      query.category = category;
    }

    const markets = await Market.find(query).sort({ createdAt: -1 });
    res.json(markets);
  } catch {
    res.status(500).json({ error: 'Failed to fetch markets' });
  }
});

// Get market by ID
router.get('/:marketId', async (req, res) => {
  try {
    const market = await Market.findOne({ marketId: req.params.marketId });
    if (!market) {
      return res.status(404).json({ error: 'Market not found' });
    }
    res.json(market);
  } catch {
    res.status(500).json({ error: 'Failed to fetch market' });
  }
});

// Get market trades
router.get('/:marketId/trades', async (req, res) => {
  try {
    const trades = await Trade.find({ marketId: req.params.marketId }).sort({
      timestamp: 1,
    });
    res.json(trades);
  } catch {
    res.status(500).json({ error: 'Failed to fetch trades' });
  }
});

// Get market probability history
router.get('/:marketId/probability', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit as string) || 100;
    const snapshots = await ProbabilitySnapshot.find({
      marketId: req.params.marketId,
    })
      .sort({ timestamp: 1 })
      .limit(limit);
    res.json(snapshots);
  } catch {
    res.status(500).json({ error: 'Failed to fetch probability history' });
  }
});

// Get current probability for a market
router.get('/:marketId/probability/current', async (req, res) => {
  try {
    const latest = await ProbabilitySnapshot.findOne({
      marketId: req.params.marketId,
    }).sort({ timestamp: -1 });

    if (!latest) {
      return res.status(404).json({ error: 'No probability data found' });
    }

    res.json({
      probabilityYes: latest.probabilityYes,
      probabilityNo: 10000 - latest.probabilityYes,
      timestamp: latest.timestamp,
      qYes: latest.qYes,
      qNo: latest.qNo,
    });
  } catch {
    res.status(500).json({ error: 'Failed to fetch current probability' });
  }
});

export default router;
