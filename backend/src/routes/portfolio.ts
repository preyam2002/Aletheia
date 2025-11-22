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

    console.log(`[Portfolio] Fetching portfolio for address: ${address}`);

    // Get all positions for this user (not just active, to catch all positions)
    let positions = await Position.find({
      trader: address as string,
      shares: { $gt: 0 }, // Only positions with shares
    }).sort({ lastUpdated: -1 }).lean();

    console.log(`[Portfolio] Found ${positions.length} positions in database`);

    // Convert positions from MIST to SUI if they appear to be in MIST (values > 1000)
    // This handles legacy data that was stored in MIST
    positions = positions.map(pos => {
      // Check if values are in MIST (typically very large numbers)
      if (pos.shares > 1000 || pos.totalCost > 1000) {
        return {
          ...pos,
          shares: pos.shares / 1_000_000_000,
          totalCost: pos.totalCost / 1_000_000_000,
          avgEntryPrice: pos.avgEntryPrice / 1_000_000_000,
        };
      }
      return pos;
    }) as typeof positions;

    // If no positions exist, try to build them from trades
    if (positions.length === 0) {
      console.log(`[Portfolio] No positions found, building from trades...`);
      positions = await buildPositionsFromTrades(address as string) as typeof positions;
      console.log(`[Portfolio] Built ${positions.length} positions from trades`);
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

            // Shares and totalCost are already in SUI (converted earlier if needed)
            // Only convert if they appear to still be in MIST (values > 1000)
            const sharesInSui = position.shares > 1000 
              ? position.shares / 1_000_000_000 
              : position.shares;
            const totalCostInSui = position.totalCost > 1000
              ? position.totalCost / 1_000_000_000
              : position.totalCost;
            const currentValue = sharesInSui * currentPrice;
            const unrealizedPnL = currentValue - totalCostInSui;

            const now = Date.now();
            const isActive = !market.isResolved && now < market.closeTime;

            return {
              ...position,
              shares: sharesInSui,
              totalCost: totalCostInSui,
              avgEntryPrice: sharesInSui > 0 ? totalCostInSui / sharesInSui : 0,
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

    // Try to find positions in database
    let positions = await Position.find({
      trader: address as string,
      marketId,
    }).lean();

    // If no positions found, try to build from trades for this market
    if (positions.length === 0) {
      const allPositions = await buildPositionsFromTrades(address as string);
      const filtered = allPositions.filter(p => p.marketId === marketId);
      // Convert PositionData to the expected type
      positions = filtered as typeof positions;
    }

    // Convert positions from MIST to SUI for consistency with main portfolio endpoint
    positions = positions.map(pos => {
      // Check if values are in MIST (typically very large numbers)
      if (pos.shares > 1000 || pos.totalCost > 1000) {
        return {
          ...pos,
          shares: pos.shares / 1_000_000_000,
          totalCost: pos.totalCost / 1_000_000_000,
          avgEntryPrice: pos.avgEntryPrice / 1_000_000_000,
        };
      }
      return pos;
    }) as typeof positions;

    // Return empty array if no positions (instead of 404)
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

    // Convert from MIST to SUI (1 SUI = 1,000,000,000 MIST)
    const tradeQuantityInSui = trade.quantity / 1_000_000_000;
    const tradeCostInSui = trade.cost / 1_000_000_000;

    // Handle buy vs sell trades
    if (trade.isSell) {
      // For sell trades, subtract shares and reduce totalCost proportionally
      // Using FIFO: reduce shares and cost proportionally
      if (position.shares > 0) {
        const sharesRatio = Math.min(1, tradeQuantityInSui / position.shares);
        position.shares = Math.max(0, position.shares - tradeQuantityInSui);
        position.totalCost = Math.max(0, position.totalCost * (1 - sharesRatio));
        if (position.shares > 0) {
          position.avgEntryPrice = position.totalCost / position.shares;
        } else {
          position.avgEntryPrice = 0;
        }
      }
    } else {
      // For buy trades, add shares and cost
      position.totalCost += tradeCostInSui;
      position.shares += tradeQuantityInSui;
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
