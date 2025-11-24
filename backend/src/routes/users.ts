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

          // Only add to results if there's a cost (avoid showing markets with 0 cost)
          if (cost > 0 && !marketResults.has(position.marketId)) {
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

      // IMPORTANT: Position stores values in SUI (not MIST)
      // position.shares and position.totalCost are already in SUI
      // But trades store values in MIST and need conversion
      const MIST_TO_SUI = 1_000_000_000;

      let earnings = 0;
      if (userWon && position.shares > 0) {
        // User won and has shares - calculate earnings from position shares
        // Position.shares is already in SUI (no conversion needed)
        // Earnings = shares redeemed at face value (1 SUI per share)
        earnings = position.shares;
      }
      // If position has 0 shares, earnings = 0 (they sold before resolution, no shares to redeem)

      // Calculate cost: use marketCosts (net cost from all trades) as it represents total investment
      // marketCosts is in MIST (from trades), position.totalCost is in SUI
      const costFromTrades =
        (marketCosts[position.marketId] || 0) / 1_000_000_000;
      const costInSui = position.totalCost; // Already in SUI

      // Use net cost from trades (total invested), but if position has shares,
      // ensure we use at least the position cost (for cases where trades might be missing)
      // If position has 0 shares, only use costFromTrades (they sold everything)
      const finalCost =
        position.shares > 0
          ? costFromTrades > 0
            ? costFromTrades
            : costInSui > 0
            ? costInSui
            : 0
          : costFromTrades; // If 0 shares, only use trade-based cost

      // Get or initialize market result
      const existing = marketResults.get(position.marketId);

      if (existing) {
        // Aggregate earnings from all positions in this market
        existing.earnings += earnings;
        // For multi-outcome markets with multiple positions, sum the costs per outcome
        // For binary markets, finalCost should be the same across iterations (one position per market)
        // Add the position-specific cost to get total cost across all outcomes
        existing.cost += costInSui; // Use position.totalCost (costInSui) for accurate per-outcome cost
        existing.net = existing.earnings - existing.cost;
      } else {
        // Only add to results if position has shares OR earnings
        // If position has 0 shares, skip it and let fallback calculate earnings from trades
        // This handles cases where position exists but wasn't updated (stale data)
        if (position.shares > 0 && (finalCost > 0 || earnings > 0)) {
          marketResults.set(position.marketId, {
            cost: finalCost,
            earnings,
            net: earnings - finalCost,
            statement: position.statement || market.statement,
            resolveTime: market.resolveTime || market.createdAt,
          });
        }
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
      // Handle markets with trades but no positions, OR positions with 0 shares
      const hasPositionWithShares = resolvedPositions.some(
        (p) => p.marketId === marketId && p.shares > 0
      );

      if (
        !marketResults.has(marketId) &&
        (marketCosts[marketId] || !hasPositionWithShares)
      ) {
        const market = marketMap.get(marketId);
        if (market) {
          // Calculate earnings from trades (fallback if no position exists or position has 0 shares)
          const marketTrades = trades.filter((t) => t.marketId === marketId);

          let earnings = 0;

          // Check if market is multi-outcome or binary
          if (
            market.marketType === "multi-outcome" ||
            (market.outcomeCount && market.outcomeCount > 2)
          ) {
            // Multi-outcome market: check if trade's outcomeIndex matches winningOutcomeIndex
            if (market.winningOutcomeIndex !== undefined) {
              // Calculate net shares (buys - sells) for the winning outcome
              let netShares = 0;
              for (const trade of marketTrades) {
                if (trade.outcomeIndex === market.winningOutcomeIndex) {
                  if (trade.isSell) {
                    netShares -= trade.quantity;
                  } else {
                    netShares += trade.quantity;
                  }
                }
              }
              // Convert net shares from MIST to SUI
              if (netShares > 0) {
                earnings = netShares / 1_000_000_000;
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
              // Calculate net shares (buys - sells) for the winning outcome
              let netShares = 0;
              for (const trade of marketTrades) {
                const tradeWon =
                  (trade.outcomeIndex === 0 && marketOutcome === true) ||
                  (trade.outcomeIndex === 1 && marketOutcome === false);

                if (tradeWon) {
                  if (trade.isSell) {
                    netShares -= trade.quantity;
                  } else {
                    netShares += trade.quantity;
                  }
                }
              }
              // Convert net shares from MIST to SUI
              if (netShares > 0) {
                earnings = netShares / 1_000_000_000;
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
    // Calculate totals from resolved markets only (exclude unresolved markets)
    let totalCostResolved = 0;
    for (const [marketId, result] of marketResults.entries()) {
      const market = marketMap.get(marketId);
      // Only include resolved markets in totals
      if (market && market.isResolved) {
        totalEarnings += result.earnings;
        totalCostResolved += result.cost;
      }

      // Add all markets to earnings history (resolved + unresolved)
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
      totalCost: totalCost / 1_000_000_000, // Convert to SUI - total investment across all markets
      totalEarnings: totalEarnings, // Already in SUI - earnings from resolved markets only
      netProfit: totalEarnings - totalCostResolved, // Net profit from resolved markets (earnings - cost of resolved markets)
      earningsHistory,
      totalTrades: trades.length,
    });
  } catch (error) {
    console.error("Error calculating user earnings:", error);
    res.status(500).json({ error: "Failed to calculate user earnings" });
  }
});

export default router;
