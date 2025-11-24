import express from "express";
import Trade from "../models/Trade";
import Market from "../models/Market";
import { Position } from "../models/Position";

const router = express.Router();

// Get user earnings
router.get("/:address/earnings", async (req, res) => {
  try {
    const { address } = req.params;

    // Get all trades for this user to calculate total cost
    const trades = await Trade.find({ trader: address }).sort({ timestamp: 1 });

    // Calculate total cost from all trades (in MIST - smallest SUI units)
    let totalCost = 0;
    const marketCosts: Record<string, number> = {};

    for (const trade of trades) {
      // For sell trades, cost is negative (refund), so we need to track net cost
      if (trade.isSell) {
        marketCosts[trade.marketId] =
          (marketCosts[trade.marketId] || 0) - trade.cost;
        totalCost -= trade.cost; // Subtract refund from total cost
      } else {
        marketCosts[trade.marketId] =
          (marketCosts[trade.marketId] || 0) + trade.cost;
        totalCost += trade.cost;
      }
    }

    // Get all positions for this user (not filtered by marketStatus)
    const allPositions = await Position.find({
      trader: address,
    });

    // Get all markets where user has positions or trades
    const marketIds = new Set<string>();
    allPositions.forEach((p) => marketIds.add(p.marketId));
    trades.forEach((t) => marketIds.add(t.marketId));

    const markets = await Market.find({
      marketId: { $in: Array.from(marketIds) },
    });

    const marketMap = new Map<string, (typeof markets)[0]>();
    markets.forEach((m) => marketMap.set(m.marketId, m));

    // Filter to only resolved positions (positions in resolved markets)
    const resolvedPositions = allPositions.filter((position) => {
      const market = marketMap.get(position.marketId);
      return market && market.isResolved;
    });

    // Calculate earnings from resolved positions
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

    // Group positions by market to handle multiple positions in same market
    const marketResults = new Map<
      string,
      {
        cost: number;
        earnings: number;
        net: number;
        statement: string;
        resolveTime: number;
      }
    >();

    // Process resolved positions
    for (const position of resolvedPositions) {
      const market = marketMap.get(position.marketId);
      if (!market || !market.isResolved) {
        continue;
      }

      // Check if user's position matches outcome
      // For multi-outcome markets, check outcomeIndex; for binary markets, check position string
      let userWon = false;

      if (
        market.marketType === "multi-outcome" ||
        (market.outcomeCount && market.outcomeCount > 2)
      ) {
        // Multi-outcome market: check if position's outcomeIndex matches winningOutcomeIndex
        if (
          market.winningOutcomeIndex !== undefined &&
          position.outcomeIndex !== undefined
        ) {
          userWon = position.outcomeIndex === market.winningOutcomeIndex;
        }
      } else {
        // Binary market: derive outcome from winningOutcomeIndex if outcome is not set
        const marketOutcome =
          market.outcome !== undefined
            ? market.outcome
            : market.winningOutcomeIndex === 0
            ? true
            : market.winningOutcomeIndex === 1
            ? false
            : undefined;

        if (marketOutcome === undefined || marketOutcome === null) {
          // Market resolved but no clear outcome - assume no payout
          // Use position.totalCost if available, otherwise fall back to trades
          // Both are in MIST, convert to SUI
          const MIST_TO_SUI = 1_000_000_000;
          const costFromPosition = position.totalCost / MIST_TO_SUI;
          const costFromTrades =
            (marketCosts[position.marketId] || 0) / MIST_TO_SUI;
          const cost = costFromPosition > 0 ? costFromPosition : costFromTrades;

          if (!marketResults.has(position.marketId)) {
            marketResults.set(position.marketId, {
              cost,
              earnings: 0,
              net: -cost,
              statement: position.statement || market.statement,
              resolveTime: market.resolveTime || market.createdAt,
            });
          }
          continue;
        }

        // Check if user's position matches outcome for binary markets
        // Check outcomeIndex first if available, then fall back to position string
        if (position.outcomeIndex !== undefined) {
          userWon =
            (position.outcomeIndex === 0 && marketOutcome === true) ||
            (position.outcomeIndex === 1 && marketOutcome === false);
        } else {
          userWon =
            (position.position === "YES" && marketOutcome === true) ||
            (position.position === "NO" && marketOutcome === false);
        }
      }

      // Shares and totalCost are always stored in MIST from blockchain events
      // Convert to SUI for earnings calculation (1 SUI = 1_000_000_000 MIST)
      const MIST_TO_SUI = 1_000_000_000;

      let earnings = 0;
      if (userWon) {
        // User won - they get their shares redeemed at face value (1 SUI per share)
        // Shares are stored in MIST, convert to SUI
        const sharesInSui = position.shares / MIST_TO_SUI;
        earnings = sharesInSui;
      }

      // Use position.totalCost as source of truth, convert from MIST to SUI
      const costInSui = position.totalCost / MIST_TO_SUI;

      // Get or initialize market result
      const existing = marketResults.get(position.marketId);

      if (existing) {
        existing.earnings += earnings;
        // Use position cost if available, otherwise keep existing cost from trades
        if (costInSui > 0) {
          existing.cost = Math.max(existing.cost, costInSui);
        }
        existing.net = existing.earnings - existing.cost;
      } else {
        // Use position cost if available, otherwise fall back to trades
        const costFromTrades =
          (marketCosts[position.marketId] || 0) / 1_000_000_000;
        const finalCost = costInSui > 0 ? costInSui : costFromTrades;

        marketResults.set(position.marketId, {
          cost: finalCost,
          earnings,
          net: earnings - finalCost,
          statement: position.statement || market.statement,
          resolveTime: market.resolveTime || market.createdAt,
        });
      }
    }

    // Handle resolved markets where user has trades but no positions
    // This can happen if positions weren't created or were deleted
    const resolvedMarketIds = new Set(
      Array.from(marketMap.values())
        .filter((m) => m.isResolved)
        .map((m) => m.marketId)
    );

    for (const marketId of resolvedMarketIds) {
      if (!marketResults.has(marketId) && marketCosts[marketId]) {
        const market = marketMap.get(marketId);
        if (market) {
          // Calculate earnings from trades (fallback if no position exists)
          const marketTrades = trades.filter((t) => t.marketId === marketId);

          let earnings = 0;

          // Check if market is multi-outcome or binary
          if (
            market.marketType === "multi-outcome" ||
            (market.outcomeCount && market.outcomeCount > 2)
          ) {
            // Multi-outcome market: check if trade's outcomeIndex matches winningOutcomeIndex
            if (market.winningOutcomeIndex !== undefined) {
              for (const trade of marketTrades) {
                if (trade.isSell) continue; // Skip sell trades for earnings calculation

                if (trade.outcomeIndex === market.winningOutcomeIndex) {
                  // Convert quantity from MIST to SUI
                  earnings += trade.quantity / 1_000_000_000;
                }
              }
            }
          } else {
            // Binary market: derive outcome from winningOutcomeIndex if outcome is not set
            const marketOutcome =
              market.outcome !== undefined
                ? market.outcome
                : market.winningOutcomeIndex === 0
                ? true
                : market.winningOutcomeIndex === 1
                ? false
                : undefined;

            if (marketOutcome !== undefined && marketOutcome !== null) {
              // Sum up winning shares from trades
              for (const trade of marketTrades) {
                if (trade.isSell) continue; // Skip sell trades for earnings calculation

                const tradeWon =
                  (trade.outcomeIndex === 0 && marketOutcome === true) ||
                  (trade.outcomeIndex === 1 && marketOutcome === false);

                if (tradeWon) {
                  // Convert quantity from MIST to SUI
                  earnings += trade.quantity / 1_000_000_000;
                }
              }
            }
          }

          const cost = (marketCosts[marketId] || 0) / 1_000_000_000;
          if (cost > 0 || earnings > 0) {
            marketResults.set(marketId, {
              cost,
              earnings,
              net: earnings - cost,
              statement: market.statement,
              resolveTime: market.resolveTime || market.createdAt,
            });
          }
        }
      }
    }

    // Add unresolved markets as costs only
    for (const marketId of marketIds) {
      if (!marketResults.has(marketId)) {
        const market = marketMap.get(marketId);
        if (market && !market.isResolved) {
          const cost = (marketCosts[marketId] || 0) / 1_000_000_000; // Convert to SUI
          if (cost > 0) {
            marketResults.set(marketId, {
              cost,
              earnings: 0,
              net: -cost,
              statement: market.statement,
              resolveTime: market.createdAt,
            });
          }
        }
      }
    }

    // Convert to earnings history array and calculate totals
    for (const [marketId, result] of marketResults.entries()) {
      totalEarnings += result.earnings;
      earningsHistory.push({
        timestamp: result.resolveTime,
        marketId,
        statement: result.statement,
        cost: result.cost,
        earnings: result.earnings,
        net: result.net,
        cumulative: 0, // Will be calculated after sorting
      });
    }

    // Sort by timestamp
    earningsHistory.sort((a, b) => a.timestamp - b.timestamp);

    // Calculate cumulative with sorted order
    let runningCumulative = 0;
    for (const entry of earningsHistory) {
      runningCumulative += entry.net;
      entry.cumulative = runningCumulative;
    }

    res.json({
      address,
      totalCost: totalCost / 1_000_000_000, // Convert to SUI
      totalEarnings: totalEarnings, // Already in SUI
      netProfit: totalEarnings - totalCost / 1_000_000_000, // Convert cost to SUI
      earningsHistory,
      totalTrades: trades.length,
    });
  } catch (error) {
    console.error("Error calculating user earnings:", error);
    res.status(500).json({ error: "Failed to calculate user earnings" });
  }
});

export default router;
