import express from 'express';
import Trade from '../models/Trade';
import Market from '../models/Market';
import { SuiClient } from '@mysten/sui/client';

const router = express.Router();

// Get user earnings
router.get('/:address/earnings', async (req, res) => {
  try {
    const { address } = req.params;
    const SUI_RPC_URL = process.env.SUI_RPC_URL || 'https://fullnode.testnet.sui.io:443';
    const client = new SuiClient({ url: SUI_RPC_URL });

    // Get all trades for this user
    const trades = await Trade.find({ trader: address }).sort({ timestamp: 1 });

    // Get all resolved markets
    const resolvedMarkets = await Market.find({ isResolved: true }).sort({ createdAt: 1 });

    // Calculate costs and potential earnings
    let totalCost = 0;
    let totalEarnings = 0;
    const earningsHistory: Array<{
      timestamp: number;
      marketId: string;
      statement: string;
      cost: number;
      earnings: number;
      net: number;
      cumulative: number;
    }> = [];

    let cumulativeEarnings = 0;

    // Process trades to calculate costs
    const marketCosts: Record<string, number> = {};
    const marketShares: Record<string, { yes: number; no: number }> = {};

    for (const trade of trades) {
      if (!marketCosts[trade.marketId]) {
        marketCosts[trade.marketId] = 0;
        marketShares[trade.marketId] = { yes: 0, no: 0 };
      }
      marketCosts[trade.marketId] += trade.cost;
      totalCost += trade.cost;

      if (trade.outcomeIndex === 0) {
        marketShares[trade.marketId].yes += trade.quantity;
      } else {
        marketShares[trade.marketId].no += trade.quantity;
      }
    }

    // For resolved markets, calculate earnings
    for (const market of resolvedMarkets) {
      const cost = marketCosts[market.marketId] || 0;
      if (cost === 0) continue; // User didn't trade in this market

      let earnings = 0;
      let userWinningShares = 0;
      let totalWinningShares = 0;

      try {
        // Get market object from blockchain to calculate actual payout
        const marketObject = await client.getObject({
          id: market.marketId,
          options: { showContent: true },
        });

        if (marketObject.data && 'content' in marketObject.data) {
          const content = marketObject.data.content as {
            fields: Record<string, unknown>;
          };
          const fields = content.fields;

          const outcome = market.outcome !== undefined 
            ? market.outcome 
            : (market.winningOutcomeIndex === 0 ? true : market.winningOutcomeIndex === 1 ? false : undefined);
          const qYes = Number(fields.q_yes || 0);
          const qNo = Number(fields.q_no || 0);

          // Get user shares from our trade data
          const shares = marketShares[market.marketId] || { yes: 0, no: 0 };

          if (outcome === true) {
            // YES won
            userWinningShares = shares.yes;
            totalWinningShares = qYes;
          } else if (outcome === false) {
            // NO won
            userWinningShares = shares.no;
            totalWinningShares = qNo;
          }

          // Calculate payout: 1:1 for winning shares (in smallest SUI units)
          if (userWinningShares > 0 && totalWinningShares > 0) {
            // Payout is 1:1, so earnings = userWinningShares
            // But we need to get the actual balance to calculate proportion
            // For now, use simple 1:1 calculation
            earnings = userWinningShares;
          }
        }
      } catch (error) {
        console.error(`Error fetching market ${market.marketId}:`, error);
        // Fallback: assume no earnings if we can't fetch market
        earnings = 0;
      }

      const net = earnings - cost;
      cumulativeEarnings += net;
      totalEarnings += earnings;

      earningsHistory.push({
        timestamp: market.resolveTime || market.createdAt,
        marketId: market.marketId,
        statement: market.statement,
        cost,
        earnings,
        net,
        cumulative: cumulativeEarnings,
      });
    }

    // Add unresolved markets as costs only
    const unresolvedMarkets = await Market.find({
      isResolved: false,
      marketId: { $in: Object.keys(marketCosts) },
    });

    for (const market of unresolvedMarkets) {
      const cost = marketCosts[market.marketId] || 0;
      if (cost === 0) continue;

      earningsHistory.push({
        timestamp: market.createdAt,
        marketId: market.marketId,
        statement: market.statement,
        cost,
        earnings: 0,
        net: -cost,
        cumulative: cumulativeEarnings - cost,
      });
      cumulativeEarnings -= cost;
    }

    // Sort by timestamp
    earningsHistory.sort((a, b) => a.timestamp - b.timestamp);

    // Recalculate cumulative with sorted order
    let runningCumulative = 0;
    for (const entry of earningsHistory) {
      runningCumulative += entry.net;
      entry.cumulative = runningCumulative;
    }

    res.json({
      address,
      totalCost: totalCost / 1_000_000_000, // Convert to SUI
      totalEarnings: totalEarnings / 1_000_000_000, // Convert to SUI
      netProfit: (totalEarnings - totalCost) / 1_000_000_000, // Convert to SUI
      earningsHistory: earningsHistory.map((entry) => ({
        ...entry,
        cost: entry.cost / 1_000_000_000,
        earnings: entry.earnings / 1_000_000_000,
        net: entry.net / 1_000_000_000,
        cumulative: entry.cumulative / 1_000_000_000,
      })),
      totalTrades: trades.length,
    });
  } catch (error) {
    console.error('Error calculating user earnings:', error);
    res.status(500).json({ error: 'Failed to calculate user earnings' });
  }
});

export default router;



