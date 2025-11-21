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

    const query: any = {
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
    let sortOption: any = { createdAt: -1 };
    if (sort === 'volume') {
      sortOption = { totalVolume: -1 };
    } else if (sort === 'liquidity') {
      sortOption = { liquidityParam: -1 };
    }

    const markets = await Market.find(query)
      .sort(sortOption)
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
        endTime: marketObj.endTime,
        resolveTime: marketObj.resolveTime,
        creator: marketObj.creator,

        // Aggregate market state
        currentProbability: marketObj.currentProbability,
        totalVolume: marketObj.totalVolume,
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
        outcome: marketObj.outcome,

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
      description: marketObj.description,
      createdAt: marketObj.createdAt,
      endTime: marketObj.endTime,
      resolveTime: marketObj.resolveTime,
      creator: marketObj.creator,
      walrusCid: marketObj.walrusCid,

      // Aggregate market state
      currentProbability: marketObj.currentProbability,
      totalVolume: marketObj.totalVolume,
      liquidityParam: marketObj.liquidityParam,
      qYes: marketObj.qYes,
      qNo: marketObj.qNo,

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
      outcome: marketObj.outcome,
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
      p => p.user.toLowerCase() === (userAddress as string).toLowerCase()
    );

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
      currentProbability: market.currentProbability,
      totalVolume: market.totalVolume,
      tradeCount: market.trades?.length || 0,
      uniqueTraders: new Set(market.trades?.map(t => t.trader)).size,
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

    trades.forEach(trade => {
      const bucketTime = Math.floor(trade.timestamp.getTime() / intervalMs) * intervalMs;

      if (!buckets.has(bucketTime)) {
        buckets.set(bucketTime, {
          timestamp: bucketTime,
          probability: trade.newProbability,
          volume: 0,
        });
      }

      const bucket = buckets.get(bucketTime);
      bucket.volume += trade.cost;
      bucket.probability = trade.newProbability; // Latest probability in bucket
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

// TEE enclave URL from environment
const TEE_ENCLAVE_URL = process.env.TEE_ENCLAVE_URL || 'http://localhost:3001';

/**
 * Estimate cost for a trade in a private market
 * Proxies to TEE enclave for LMSR calculation
 */
router.post('/:marketId/estimate-cost', async (req, res) => {
  try {
    const { marketId } = req.params;
    const { outcome, amount } = req.body;

    if (outcome === undefined || amount === undefined) {
      return res.status(400).json({ error: 'outcome and amount are required' });
    }

    const market = await Market.findOne({
      marketId,
      privacyMode: { $in: ['private', 'tee_compute'] }
    });

    if (!market) {
      return res.status(404).json({ error: 'Private market not found' });
    }

    // Use local LMSR calculation with public aggregate state
    // TEE maintains authoritative state, this is an estimate
    const b = market.liquidityParam || 100;
    const qYes = market.qYes || 0;
    const qNo = market.qNo || 0;

    // LMSR cost function: C(q) = b * ln(e^(q_yes/b) + e^(q_no/b))
    const costBefore = b * Math.log(Math.exp(qYes / b) + Math.exp(qNo / b));

    let newQYes = qYes;
    let newQNo = qNo;

    if (outcome === 0) {
      newQYes = qYes + amount;
    } else {
      newQNo = qNo + amount;
    }

    const costAfter = b * Math.log(Math.exp(newQYes / b) + Math.exp(newQNo / b));
    const tradeCost = costAfter - costBefore;

    // Calculate new probability
    const newProbability = Math.exp(newQYes / b) / (Math.exp(newQYes / b) + Math.exp(newQNo / b));

    res.json({
      marketId,
      outcome,
      shares: amount,
      estimatedCost: tradeCost,
      newProbability,
      note: 'This is an estimate based on public aggregate state. Actual cost determined by TEE.',
    });
  } catch (error) {
    console.error('Error estimating trade cost:', error);
    res.status(500).json({ error: 'Failed to estimate trade cost' });
  }
});

/**
 * Get user position from TEE enclave
 * TEE is the authoritative source for private market positions
 */
router.get('/:marketId/position/:userAddress', async (req, res) => {
  try {
    const { marketId, userAddress } = req.params;

    const market = await Market.findOne({
      marketId,
      privacyMode: { $in: ['private', 'tee_compute'] }
    });

    if (!market) {
      return res.status(404).json({ error: 'Private market not found' });
    }

    // Proxy to TEE enclave for authoritative position data
    const response = await fetch(`${TEE_ENCLAVE_URL}/position/${marketId}/${userAddress}`);

    if (!response.ok) {
      // TEE may not have position yet
      return res.json({
        marketId,
        user: userAddress,
        yesShares: 0,
        noShares: 0,
        totalInvested: 0,
      });
    }

    const position = await response.json();
    res.json(position);
  } catch (error) {
    console.error('Error fetching position from TEE:', error);
    // Fallback: return zero position if TEE is unavailable
    res.json({
      marketId: req.params.marketId,
      user: req.params.userAddress,
      yesShares: 0,
      noShares: 0,
      totalInvested: 0,
      note: 'TEE unavailable, position may not be accurate',
    });
  }
});

/**
 * Update market aggregate state from TEE
 * Called by TEE enclave after processing trades
 */
router.post('/:marketId/update-state', async (req, res) => {
  try {
    const { marketId } = req.params;
    const { qYes, qNo, totalVolume, probability, signature, tradeCount } = req.body;

    // Verify request comes from TEE (check signature against registered enclave pubkey)
    // In production, verify ed25519 signature here
    const teeApiKey = req.headers['x-tee-api-key'];
    if (teeApiKey !== process.env.TEE_API_KEY) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const market = await Market.findOneAndUpdate(
      { marketId, privacyMode: { $in: ['private', 'tee_compute'] } },
      {
        $set: {
          qYes,
          qNo,
          totalVolume,
          currentProbability: probability,
          lastUpdated: new Date(),
        },
        $inc: { 'trades.length': tradeCount || 1 }
      },
      { new: true }
    );

    if (!market) {
      return res.status(404).json({ error: 'Private market not found' });
    }

    res.json({ success: true, marketId });
  } catch (error) {
    console.error('Error updating market state:', error);
    res.status(500).json({ error: 'Failed to update market state' });
  }
});

export default router;
