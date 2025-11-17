import express from 'express';
import { Position } from '../models/Position';
import { Trade } from '../models/Trade';
import { Market } from '../models/Market';

const router = express.Router();

// Get user's portfolio with real-time P/L calculations
router.get('/', async (req, res) => {
  try {
    const { address } = req.query;

    if (!address) {
      return res.status(400).json({ error: 'Wallet address required' });
    }

    // Get all active positions for this user
    let positions = await Position.find({
      trader: address as string,
      marketStatus: 'active',
      shares: { $gt: 0 }, // Only positions with shares
    }).sort({ lastUpdated: -1 }).lean();

    // If no positions exist, try to build them from trades
    if (positions.length === 0) {
      positions = await buildPositionsFromTrades(address as string);
    }

    // Update positions with current market prices
    const positionsWithCurrentPrices = await Promise.all(
      positions.map(async (position) => {
        try {
          // Fetch current market data
          const market = await Market.findOne({ marketId: position.marketId }).lean();

          if (market) {
            const currentPrice = position.position === 'YES'
              ? market.probabilityYes / 10000 // Convert from basis points
              : (10000 - market.probabilityYes) / 10000;

            const currentValue = position.shares * currentPrice;
            const unrealizedPnL = currentValue - position.totalCost;

            return {
              ...position,
              currentPrice,
              currentValue,
              unrealizedPnL,
              marketStatus: market.isResolved ? 'resolved' : market.isActive ? 'active' : 'closed',
            };
          }

          return position;
        } catch (error) {
          console.error(`Error updating position ${position.marketId}:`, error);
          return position;
        }
      })
    );

    // Calculate portfolio summary
    const summary = {
      totalPositions: positionsWithCurrentPrices.length,
      totalInvested: positionsWithCurrentPrices.reduce((sum, p) => sum + p.totalCost, 0),
      currentValue: positionsWithCurrentPrices.reduce((sum, p) => sum + (p.currentValue || 0), 0),
      unrealizedPnL: positionsWithCurrentPrices.reduce((sum, p) => sum + (p.unrealizedPnL || 0), 0),
    };

    res.json({
      positions: positionsWithCurrentPrices,
      summary,
    });
  } catch (error) {
    console.error('Error fetching portfolio:', error);
    res.status(500).json({ error: 'Failed to fetch portfolio' });
  }
});

// Get position history (closed positions)
router.get('/history', async (req, res) => {
  try {
    const { address, limit = 50, skip = 0 } = req.query;

    if (!address) {
      return res.status(400).json({ error: 'Wallet address required' });
    }

    const closedPositions = await Position.find({
      trader: address as string,
      marketStatus: { $in: ['closed', 'resolved'] },
    })
      .sort({ lastUpdated: -1 })
      .limit(Number(limit))
      .skip(Number(skip))
      .lean();

    const total = await Position.countDocuments({
      trader: address as string,
      marketStatus: { $in: ['closed', 'resolved'] },
    });

    res.json({
      positions: closedPositions,
      total,
      hasMore: total > Number(skip) + closedPositions.length,
    });
  } catch (error) {
    console.error('Error fetching position history:', error);
    res.status(500).json({ error: 'Failed to fetch position history' });
  }
});

// Get specific position details
router.get('/:marketId', async (req, res) => {
  try {
    const { marketId } = req.params;
    const { address } = req.query;

    if (!address) {
      return res.status(400).json({ error: 'Wallet address required' });
    }

    const positions = await Position.find({
      trader: address as string,
      marketId,
    }).lean();

    if (positions.length === 0) {
      return res.status(404).json({ error: 'Position not found' });
    }

    res.json({ positions });
  } catch (error) {
    console.error('Error fetching position:', error);
    res.status(500).json({ error: 'Failed to fetch position' });
  }
});

// Update position (recalculate from trades)
router.post('/recalculate', async (req, res) => {
  try {
    const { address } = req.body;

    if (!address) {
      return res.status(400).json({ error: 'Wallet address required' });
    }

    const positions = await buildPositionsFromTrades(address);

    res.json({
      message: 'Positions recalculated successfully',
      count: positions.length,
    });
  } catch (error) {
    console.error('Error recalculating positions:', error);
    res.status(500).json({ error: 'Failed to recalculate positions' });
  }
});

// Helper function to build positions from trade history
async function buildPositionsFromTrades(address: string) {
  const trades = await Trade.find({ trader: address })
    .sort({ timestamp: 1 })
    .lean();

  // Group trades by market and position (YES/NO)
  const positionMap = new Map<string, any>();

  for (const trade of trades) {
    const key = `${trade.marketId}-${trade.position}`;

    if (!positionMap.has(key)) {
      const market = await Market.findOne({ marketId: trade.marketId }).lean();

      positionMap.set(key, {
        trader: address,
        marketId: trade.marketId,
        statement: trade.statement || market?.statement || '',
        category: trade.category || market?.category || '',
        position: trade.position,
        shares: 0,
        totalCost: 0,
        avgEntryPrice: 0,
        currentPrice: 0,
        unrealizedPnL: 0,
        marketStatus: market?.isResolved ? 'resolved' : market?.isActive ? 'active' : 'closed',
        lastUpdated: new Date(),
      });
    }

    const position = positionMap.get(key);

    if (trade.type === 'BUY') {
      position.totalCost += trade.cost;
      position.shares += trade.shares;
      position.avgEntryPrice = position.totalCost / position.shares;
    } else if (trade.type === 'SELL') {
      position.shares -= trade.shares;
      // When selling, reduce total cost proportionally
      const costToRemove = position.avgEntryPrice * trade.shares;
      position.totalCost -= costToRemove;
    }

    position.lastUpdated = trade.timestamp;
  }

  // Save positions to database
  const positions = Array.from(positionMap.values()).filter(p => p.shares > 0);

  for (const position of positions) {
    await Position.findOneAndUpdate(
      {
        trader: address,
        marketId: position.marketId,
        position: position.position,
      },
      position,
      { upsert: true, new: true }
    );
  }

  return positions;
}

export default router;
