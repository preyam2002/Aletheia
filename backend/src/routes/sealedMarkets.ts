import express from 'express';
import Market from '../models/Market';

const router = express.Router();

/**
 * Get all sealed markets
 * Sealed markets have privacyMode = 'private' or 'tee_compute'
 */
router.get('/', async (req, res) => {
  try {
    const {
      category,
      status = 'active',
      sort = 'created',
      limit = 20,
      offset = 0
    } = req.query;

    const query: Record<string, unknown> = {
      privacyMode: { $in: ['private', 'tee_compute'] },
    };

    // Filter by category
    if (category && category !== 'all') {
      query.category = category;
    }

    // Filter by status
    if (status === 'active') {
      query.isResolved = false;
      query.endTime = { $gt: new Date() };
    } else if (status === 'closed') {
      query.endTime = { $lte: new Date() };
      query.isResolved = false;
    } else if (status === 'resolved') {
      query.isResolved = true;
    }

    // Sort options
    let sortOption: Record<string, number> = { createdAt: -1 };
    if (sort === 'volume') {
      sortOption = { totalVolume: -1 };
    } else if (sort === 'liquidity') {
      sortOption = { liquidityParam: -1 };
    }

    const markets = await Market.find(query)
      .sort(sortOption as Record<string, 1 | -1>)
      .limit(Number(limit))
      .skip(Number(offset));

    const total = await Market.countDocuments(query);

    // For sealed markets, hide individual trade details
    const sealedMarkets = markets.map(market => {
      const marketObj = market.toObject();

      // Only return aggregate data
      return {
        marketId: marketObj.marketId,
        statement: marketObj.statement,
        category: marketObj.category,
        createdAt: marketObj.createdAt,
        endTime: marketObj.endTime || marketObj.closeTime,
        resolveTime: marketObj.resolveTime,
        creator: marketObj.creator,

        // Aggregate market state
        currentProbability: marketObj.currentProbability || 0.5,
        totalVolume: marketObj.totalVolume || 0,
        liquidityParam: marketObj.liquidityParam,

        // Privacy configuration
        privacyMode: marketObj.privacyMode,
        sealEnabled: marketObj.sealEnabled,
        nautilusEnabled: marketObj.nautilusEnabled,

        // SEAL configuration
        keyServers: marketObj.keyServers,
        sealThreshold: marketObj.sealThreshold,

        // Resolution
        isResolved: marketObj.isResolved,
        outcome: marketObj.outcome !== undefined ? marketObj.outcome : (marketObj.winningOutcomeIndex === 0 ? true : marketObj.winningOutcomeIndex === 1 ? false : undefined),

        // Hide individual trader data
        // trades: hidden
        // positions: hidden until resolution
      };
    });

    res.json({
      markets: sealedMarkets,
      total,
      limit: Number(limit),
      offset: Number(offset),
    });
  } catch (error) {
    console.error('Error fetching sealed markets:', error);
    res.status(500).json({ error: 'Failed to fetch sealed markets' });
  }
});

/**
 * Get single sealed market by ID
 */
router.get('/:marketId', async (req, res) => {
  try {
    const { marketId } = req.params;

    const market = await Market.findOne({
      marketId,
      privacyMode: { $in: ['private', 'tee_compute'] }
    });

    if (!market) {
      return res.status(404).json({ error: 'Sealed market not found' });
    }

    const marketObj = market.toObject();

    // Return only aggregate data
    const sealedMarket = {
      marketId: marketObj.marketId,
      statement: marketObj.statement,
      category: marketObj.category,
      description: marketObj.description || '',
      createdAt: marketObj.createdAt,
      endTime: marketObj.endTime || marketObj.closeTime,
      resolveTime: marketObj.resolveTime,
      creator: marketObj.creator,
      walrusCid: marketObj.walrusCid,

      // Aggregate market state
      currentProbability: marketObj.currentProbability || 0.5,
      totalVolume: marketObj.totalVolume || 0,
      liquidityParam: marketObj.liquidityParam,
      qYes: marketObj.qYes || 0,
      qNo: marketObj.qNo || 0,

      // Privacy configuration
      privacyMode: marketObj.privacyMode,
      sealEnabled: marketObj.sealEnabled,
      nautilusEnabled: marketObj.nautilusEnabled,
      anonymizeTraders: marketObj.anonymizeTraders,

      // SEAL configuration
      keyServers: marketObj.keyServers,
      publicKeys: marketObj.publicKeys,
      sealThreshold: marketObj.sealThreshold,

      // Resolution
      isResolved: marketObj.isResolved,
      outcome: marketObj.outcome !== undefined ? marketObj.outcome : (marketObj.winningOutcomeIndex === 0 ? true : marketObj.winningOutcomeIndex === 1 ? false : undefined),
      finalProbability: marketObj.finalProbability,

      // Trade count (but not details)
      tradeCount: marketObj.trades?.length || 0,
    };

    res.json(sealedMarket);
  } catch (error) {
    console.error('Error fetching sealed market:', error);
    res.status(500).json({ error: 'Failed to fetch sealed market' });
  }
});

/**
 * Get user's positions in a sealed market
 * Only visible to the user themselves
 */
router.get('/:marketId/my-positions', async (req, res) => {
  try {
    const { marketId } = req.params;
    const { userAddress } = req.query;

    if (!userAddress) {
      return res.status(400).json({ error: 'User address required' });
    }

    const market = await Market.findOne({
      marketId,
      privacyMode: { $in: ['private', 'tee_compute'] }
    });

    if (!market) {
      return res.status(404).json({ error: 'Sealed market not found' });
    }

    // Find user's position
    const position = market.positions?.find(
      (p) => (p as { user?: string }).user?.toLowerCase() === (userAddress as string).toLowerCase()
    ) as { yesShares?: number; noShares?: number; totalInvested?: number } | undefined;

    if (!position) {
      return res.json({
        marketId,
        userAddress,
        yesShares: 0,
        noShares: 0,
        totalInvested: 0,
      });
    }

    res.json({
      marketId,
      userAddress,
      yesShares: position.yesShares || 0,
      noShares: position.noShares || 0,
      totalInvested: position.totalInvested || 0,
    });
  } catch (error) {
    console.error('Error fetching user positions:', error);
    res.status(500).json({ error: 'Failed to fetch user positions' });
  }
});

/**
 * Get SEAL key server configuration for a market
 */
router.get('/:marketId/seal-config', async (req, res) => {
  try {
    const { marketId } = req.params;

    const market = await Market.findOne({
      marketId,
      sealEnabled: true
    });

    if (!market) {
      return res.status(404).json({ error: 'SEAL-enabled market not found' });
    }

    res.json({
      marketId,
      keyServers: market.keyServers || [],
      publicKeys: market.publicKeys || [],
      threshold: market.sealThreshold || 2,
      packageId: process.env.SEALED_LMSR_PACKAGE_ID,
    });
  } catch (error) {
    console.error('Error fetching SEAL config:', error);
    res.status(500).json({ error: 'Failed to fetch SEAL config' });
  }
});

/**
 * Get market statistics (aggregate only)
 */
router.get('/:marketId/stats', async (req, res) => {
  try {
    const { marketId } = req.params;

    const market = await Market.findOne({
      marketId,
      privacyMode: { $in: ['private', 'tee_compute'] }
    });

    if (!market) {
      return res.status(404).json({ error: 'Sealed market not found' });
    }

    // Return only aggregate statistics
    res.json({
      marketId,
      currentProbability: market.currentProbability || 0.5,
      totalVolume: market.totalVolume || 0,
      tradeCount: market.trades?.length || 0,
      uniqueTraders: new Set(market.trades?.map((t) => (t as { trader?: string }).trader).filter(Boolean)).size,
      liquidityParam: market.liquidityParam,
      totalFees: market.totalFeesPaid || 0,

      // No individual trade data
      // No trader addresses
      // No position sizes
    });
  } catch (error) {
    console.error('Error fetching market stats:', error);
    res.status(500).json({ error: 'Failed to fetch market stats' });
  }
});

/**
 * Get price chart data (only probability over time)
 */
router.get('/:marketId/chart', async (req, res) => {
  try {
    const { marketId } = req.params;
    const { interval = '1h' } = req.query;

    const market = await Market.findOne({
      marketId,
      privacyMode: { $in: ['private', 'tee_compute'] }
    });

    if (!market) {
      return res.status(404).json({ error: 'Sealed market not found' });
    }

    // Return only probability changes over time
    // Aggregate trade data into time buckets without revealing individual trades
    const trades = market.trades || [];

    // Group trades by time interval
    const intervalMs = parseInterval(interval as string);
    const buckets = new Map();

    trades.forEach((trade) => {
      const tradeObj = trade as { timestamp?: Date | number; newProbability?: number };
      const timestamp = tradeObj.timestamp instanceof Date ? tradeObj.timestamp : new Date(tradeObj.timestamp || 0);
      const bucketTime = Math.floor(timestamp.getTime() / intervalMs) * intervalMs;

      if (!buckets.has(bucketTime)) {
        buckets.set(bucketTime, {
          timestamp: bucketTime,
          probability: tradeObj.newProbability || 0,
          volume: 0,
        });
      }

      const bucket = buckets.get(bucketTime);
      const cost = (trade as { cost?: number }).cost || 0;
      bucket.volume += cost;
      bucket.probability = (trade as { newProbability?: number }).newProbability || 0; // Latest probability in bucket
    });

    res.json({
      marketId,
      interval,
      data: Array.from(buckets.values()).sort((a, b) => a.timestamp - b.timestamp),
    });
  } catch (error) {
    console.error('Error fetching chart data:', error);
    res.status(500).json({ error: 'Failed to fetch chart data' });
  }
});

function parseInterval(interval: string): number {
  const value = parseInt(interval);
  const unit = interval.replace(/\d/g, '');

  switch (unit) {
    case 'm': return value * 60 * 1000;
    case 'h': return value * 60 * 60 * 1000;
    case 'd': return value * 24 * 60 * 60 * 1000;
    default: return 60 * 60 * 1000; // Default 1 hour
  }
}

export default router;
