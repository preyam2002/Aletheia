import express from 'express';
import { Position } from '../models/Position';
import type { IPosition } from '../models/Position';
import Trade from '../models/Trade';
import Market from '../models/Market';
import ProbabilitySnapshot from '../models/ProbabilitySnapshot';
import type { Document } from 'mongoose';

interface PositionWithCurrentPrice extends Omit<IPosition, keyof Document> {
  currentPrice: number;
  currentValue: number;
  unrealizedPnL: number;
}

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
      positions = await buildPositionsFromTrades(address as string) as typeof positions;
    }

    // Update positions with current market prices
    const positionsWithCurrentPrices = await Promise.all(
      positions.map(async (position) => {
        try {
          // Fetch current market data and probability
          const [market, latestProb] = await Promise.all([
            Market.findOne({ marketId: position.marketId }).lean(),
            ProbabilitySnapshot.findOne({ marketId: position.marketId })
              .sort({ timestamp: -1 })
              .lean(),
          ]);

          if (market && latestProb) {
            const currentPrice = position.position === 'YES'
              ? latestProb.probabilityYes / 10000 // Convert from basis points
              : (10000 - latestProb.probabilityYes) / 10000;

            const currentValue = position.shares * currentPrice;
            const unrealizedPnL = currentValue - position.totalCost;

            const now = Date.now();
            const isActive = !market.isResolved && now < market.closeTime;

            return {
              ...position,
              currentPrice,
              currentValue,
              unrealizedPnL,
              marketStatus: market.isResolved ? 'resolved' : isActive ? 'active' : 'closed',
            };
          }

          return {
            ...position,
            currentPrice: 0,
            currentValue: 0,
            unrealizedPnL: 0,
          };
        } catch (error) {
          console.error(`Error updating position ${position.marketId}:`, error);
          return {
            ...position,
            currentPrice: 0,
            currentValue: 0,
            unrealizedPnL: 0,
          };
        }
      })
    );

    // Calculate portfolio summary
    const summary = {
      totalPositions: positionsWithCurrentPrices.length,
      totalInvested: positionsWithCurrentPrices.reduce((sum: number, p) => sum + ((p as PositionWithCurrentPrice).totalCost || 0), 0),
      currentValue: positionsWithCurrentPrices.reduce((sum: number, p) => sum + ((p as PositionWithCurrentPrice).currentValue || 0), 0),
      unrealizedPnL: positionsWithCurrentPrices.reduce((sum: number, p) => sum + ((p as PositionWithCurrentPrice).unrealizedPnL || 0), 0),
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
  interface PositionData {
    trader: string;
    marketId: string;
    statement: string;
    category?: string;
    position: 'YES' | 'NO';
    shares: number;
    totalCost: number;
    avgEntryPrice: number;
    currentPrice: number;
    unrealizedPnL: number;
    marketStatus: 'active' | 'closed' | 'resolved';
    lastUpdated: Date;
  }
  const positionMap = new Map<string, PositionData>();

  for (const trade of trades) {
    const positionSide = trade.outcomeIndex === 0 ? 'YES' : 'NO';
    const key = `${trade.marketId}-${positionSide}`;

    if (!positionMap.has(key)) {
      const market = await Market.findOne({ marketId: trade.marketId }).lean();

      const now = Date.now();
      const isActive = market && !market.isResolved && now < market.closeTime;

      positionMap.set(key, {
        trader: address,
        marketId: trade.marketId,
        statement: market?.statement || '',
        category: market?.category || '',
        position: positionSide,
        shares: 0,
        totalCost: 0,
        avgEntryPrice: 0,
        currentPrice: 0,
        unrealizedPnL: 0,
        marketStatus: market?.isResolved ? 'resolved' : isActive ? 'active' : 'closed',
        lastUpdated: new Date(trade.timestamp),
      });
    }

    const position = positionMap.get(key);
    if (!position) continue;

    // Handle buy vs sell trades
    if (trade.isSell) {
      // For sell trades, subtract shares and reduce totalCost proportionally
      // Using FIFO: reduce shares and cost proportionally
      if (position.shares > 0) {
        const sharesRatio = Math.min(1, trade.quantity / position.shares);
        position.shares = Math.max(0, position.shares - trade.quantity);
        position.totalCost = Math.max(0, position.totalCost * (1 - sharesRatio));
        if (position.shares > 0) {
          position.avgEntryPrice = position.totalCost / position.shares;
        } else {
          position.avgEntryPrice = 0;
        }
      }
    } else {
      // For buy trades, add shares and cost
      position.totalCost += trade.cost;
      position.shares += trade.quantity;
      if (position.shares > 0) {
        position.avgEntryPrice = position.totalCost / position.shares;
      }
    }
    position.lastUpdated = new Date(trade.timestamp);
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
