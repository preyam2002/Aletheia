import express from 'express';
import Market from '../models/Market';
import Trade from '../models/Trade';
import ProbabilitySnapshot from '../models/ProbabilitySnapshot';
import { EarlyResolution } from '../models/EarlyResolution';

const router = express.Router();

// Get all markets (with optional category filter)
router.get('/', async (req, res) => {
  try {
    const { category } = req.query;

    // Build query
    const query: Record<string, unknown> = {};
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
      .select('timestamp probabilityYes qYes qNo outcomeProbabilities outcomeCount')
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
    })
      .select('timestamp probabilityYes qYes qNo outcomeProbabilities outcomeCount outcomeShares')
      .sort({ timestamp: -1 });

    if (!latest) {
      return res.status(404).json({ error: 'No probability data found' });
    }

    // Handle both binary and multi-outcome markets
    if (latest.outcomeProbabilities && latest.outcomeProbabilities.length > 0) {
      // Multi-outcome market response
      res.json({
        outcomeProbabilities: latest.outcomeProbabilities,
        outcomeCount: latest.outcomeCount,
        timestamp: latest.timestamp,
        outcomeShares: latest.outcomeShares,
      });
    } else {
      // Binary market response (backward compatible)
      res.json({
        probabilityYes: latest.probabilityYes || 5000,
        probabilityNo: (10000 - (latest.probabilityYes || 5000)),
        timestamp: latest.timestamp,
        qYes: latest.qYes,
        qNo: latest.qNo,
      });
    }
  } catch {
    res.status(500).json({ error: 'Failed to fetch current probability' });
  }
});

// Get trending markets (most volume in last 24h)
router.get('/discover/trending', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit as string) || 10;
    const hoursAgo = parseInt(req.query.hours as string) || 24;
    const cutoffTime = Date.now() - hoursAgo * 60 * 60 * 1000;

    // Get trades in the last X hours grouped by market
    const trendingData = await Trade.aggregate([
      { $match: { timestamp: { $gte: cutoffTime } } },
      {
        $group: {
          _id: '$marketId',
          totalVolume: { $sum: '$cost' },
          tradeCount: { $sum: 1 },
          lastTradeTime: { $max: '$timestamp' },
        },
      },
      { $sort: { totalVolume: -1 } },
      { $limit: limit },
    ]);

    // Fetch full market details
    const marketIds = trendingData.map((t) => t._id);
    const markets = await Market.find({ marketId: { $in: marketIds } });

    // Merge trending data with market details
    const trendingMarkets = markets.map((market) => {
      const trendData = trendingData.find((t) => t._id === market.marketId);
      return {
        ...market.toObject(),
        trending: {
          volume24h: trendData?.totalVolume || 0,
          tradeCount24h: trendData?.tradeCount || 0,
          lastTradeTime: trendData?.lastTradeTime || 0,
        },
      };
    });

    // Sort by volume to maintain order
    trendingMarkets.sort(
      (a, b) => b.trending.volume24h - a.trending.volume24h
    );

    res.json(trendingMarkets);
  } catch (error) {
    console.error('Error fetching trending markets:', error);
    res.status(500).json({ error: 'Failed to fetch trending markets' });
  }
});

// Get markets by category with stats
router.get('/discover/categories', async (req, res) => {
  try {
    // Get market counts by category
    const categoryStats = await Market.aggregate([
      {
        $group: {
          _id: '$category',
          count: { $sum: 1 },
          activeCount: {
            $sum: { $cond: [{ $eq: ['$isResolved', false] }, 1, 0] },
          },
        },
      },
      { $sort: { count: -1 } },
    ]);

    res.json(categoryStats);
  } catch (error) {
    console.error('Error fetching category stats:', error);
    res.status(500).json({ error: 'Failed to fetch category stats' });
  }
});

// Search markets
router.get('/discover/search', async (req, res) => {
  try {
    const { q, category, type, status } = req.query;

    if (!q || typeof q !== 'string') {
      return res.status(400).json({ error: 'Search query required' });
    }

    // Build query
    const query: Record<string, unknown> = {
      statement: { $regex: q, $options: 'i' }, // Case-insensitive search
    };

    if (category && category !== 'all') {
      query.category = category;
    }

    if (type && type !== 'all') {
      query.marketType = type;
    }

    if (status === 'active') {
      query.isResolved = false;
      query.closeTime = { $gt: Date.now() };
    } else if (status === 'resolved') {
      query.isResolved = true;
    }

    const markets = await Market.find(query)
      .sort({ createdAt: -1 })
      .limit(50);

    res.json(markets);
  } catch (error) {
    console.error('Error searching markets:', error);
    res.status(500).json({ error: 'Failed to search markets' });
  }
});

// Get hot markets (combination of volume, recency, and activity)
router.get('/discover/hot', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit as string) || 10;
    const cutoffTime = Date.now() - 24 * 60 * 60 * 1000; // Last 24 hours

    // Get recent trade activity
    const activityData = await Trade.aggregate([
      { $match: { timestamp: { $gte: cutoffTime } } },
      {
        $group: {
          _id: '$marketId',
          totalVolume: { $sum: '$cost' },
          tradeCount: { $sum: 1 },
          uniqueTraders: { $addToSet: '$trader' },
        },
      },
      {
        $addFields: {
          uniqueTraderCount: { $size: '$uniqueTraders' },
          hotScore: {
            $add: [
              { $multiply: ['$totalVolume', 0.0000001] }, // Volume factor
              { $multiply: ['$tradeCount', 10] }, // Trade count factor
              { $multiply: ['$uniqueTraderCount', 50] }, // Unique traders factor
            ],
          },
        },
      },
      { $sort: { hotScore: -1 } },
      { $limit: limit },
    ]);

    // Fetch full market details
    const marketIds = activityData.map((t) => t._id);
    const markets = await Market.find({
      marketId: { $in: marketIds },
      isResolved: false,
    });

    // Merge activity data with market details
    const hotMarkets = markets.map((market) => {
      const activity = activityData.find((a) => a._id === market.marketId);
      return {
        ...market.toObject(),
        hot: {
          score: activity?.hotScore || 0,
          volume24h: activity?.totalVolume || 0,
          tradeCount24h: activity?.tradeCount || 0,
          uniqueTraders24h: activity?.uniqueTraderCount || 0,
        },
      };
    });

    // Sort by hot score
    hotMarkets.sort((a, b) => b.hot.score - a.hot.score);

    res.json(hotMarkets);
  } catch (error) {
    console.error('Error fetching hot markets:', error);
    res.status(500).json({ error: 'Failed to fetch hot markets' });
  }
});

// Request early resolution for a market
router.post('/:marketId/early-resolution', async (req, res) => {
  try {
    const { marketId } = req.params;
    const { requester, sealBlobId, depositTxDigest } = req.body;

    if (!requester || !sealBlobId || !depositTxDigest) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const market = await Market.findOne({ marketId });

    if (!market) {
      return res.status(404).json({ error: 'Market not found' });
    }

    if (market.isResolved) {
      return res.status(400).json({ error: 'Market already resolved' });
    }

    // Check if there's already a voting/pending request for this market
    const existingRequest = await EarlyResolution.findOne({
      marketId,
      status: { $in: ['pending', 'voting'] },
    });

    if (existingRequest) {
      return res.status(400).json({ error: 'Early resolution already requested for this market' });
    }

    // Create early resolution request with voting
    const votingDeadline = new Date();
    votingDeadline.setHours(votingDeadline.getHours() + 24); // 24 hour voting period

    const earlyResolution = new EarlyResolution({
      marketId,
      requester,
      sealBlobId,
      depositTxDigest,
      depositAmount: 1000000000, // 1 SUI in MIST
      status: 'voting',
      votingDeadline,
      requiredVotes: 3,
      requiredConsensus: 66, // 66% approval needed
      approveVotes: 0,
      rejectVotes: 0,
      abstainVotes: 0,
    });

    await earlyResolution.save();

    res.json({
      success: true,
      earlyResolution: {
        id: earlyResolution._id,
        marketId: earlyResolution.marketId,
        status: earlyResolution.status,
        createdAt: earlyResolution.createdAt,
      },
    });
  } catch (error) {
    console.error('Error creating early resolution request:', error);
    res.status(500).json({ error: 'Failed to create early resolution request' });
  }
});

// Get early resolution requests for a market
router.get('/:marketId/early-resolution', async (req, res) => {
  try {
    const { marketId } = req.params;

    const requests = await EarlyResolution.find({ marketId }).sort({
      createdAt: -1,
    });

    res.json({ requests });
  } catch (error) {
    console.error('Error fetching early resolution requests:', error);
    res.status(500).json({ error: 'Failed to fetch early resolution requests' });
  }
});

// Get all pending early resolution requests (for oracles)
router.get('/early-resolution/pending', async (req, res) => {
  try {
    // Use aggregation to join markets in a single query
    const requestsWithMarkets = await EarlyResolution.aggregate([
      // Match pending resolutions
      { $match: { status: 'pending' } },
      // Sort by creation date
      { $sort: { createdAt: -1 } },
      // Limit to 50 results
      { $limit: 50 },
      // Left join with Market collection
      {
        $lookup: {
          from: 'markets',
          localField: 'marketId',
          foreignField: 'marketId',
          as: 'market',
        },
      },
      // Unwind market array (it will be empty array if no match)
      {
        $unwind: {
          path: '$market',
          preserveNullAndEmptyArrays: true,
        },
      },
      // Project only necessary fields
      {
        $project: {
          _id: 1,
          marketId: 1,
          requester: 1,
          sealBlobId: 1,
          depositAmount: 1,
          status: 1,
          votingDeadline: 1,
          requiredVotes: 1,
          requiredConsensus: 1,
          approveVotes: 1,
          rejectVotes: 1,
          abstainVotes: 1,
          createdAt: 1,
          'market.statement': 1,
          'market.category': 1,
          'market.closeTime': 1,
        },
      },
    ]);

    res.json({ requests: requestsWithMarkets });
  } catch (error) {
    console.error('Error fetching pending early resolution requests:', error);
    res.status(500).json({ error: 'Failed to fetch pending early resolution requests' });
  }
});

export default router;
