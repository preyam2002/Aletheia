import express from "express";
import Trade from "../models/Trade";
import Market from "../models/Market";
import { Position } from "../models/Position";

const router = express.Router();

interface _UserStats {
  address: string;
  totalTrades: number;
  totalVolume: number;
  marketsParticipated: number;
  totalProfit: number;
  winRate: number;
  avgTradeSize: number;
  rank: number;
}

// Get global leaderboard
router.get("/global", async (req, res) => {
  try {
    const limit = parseInt(req.query.limit as string) || 100;
    const sortBy = (req.query.sortBy as string) || "volume"; // volume, trades, profit, winRate

    // Aggregate user statistics
    const userStats = await Trade.aggregate([
      {
        $group: {
          _id: "$trader",
          totalTrades: { $sum: 1 },
          totalVolume: { $sum: "$cost" },
          marketsParticipated: { $addToSet: "$marketId" },
        },
      },
      {
        $project: {
          address: "$_id",
          totalTrades: 1,
          totalVolume: 1,
          marketsParticipated: { $size: "$marketsParticipated" },
          avgTradeSize: {
            $cond: {
              if: { $gt: ["$totalTrades", 0] },
              then: { $divide: ["$totalVolume", "$totalTrades"] },
              else: 0,
            },
          },
        },
      },
      {
        $sort:
          sortBy === "trades"
            ? { totalTrades: -1 }
            : sortBy === "markets"
            ? { marketsParticipated: -1 }
            : { totalVolume: -1 }, // default to volume
      },
      { $limit: limit },
    ]);

    // Add ranks and calculate profit/win rate for each user
    const leaderboardWithStats = await Promise.all(
      userStats.map(async (user) => {
        const profitStats = await calculateProfitAndWinRate(user.address);
        return {
          ...user,
          totalProfit: profitStats.totalProfit,
          winRate: profitStats.winRate,
          marketsWon: profitStats.marketsWon,
          marketsLost: profitStats.marketsLost,
        };
      })
    );

    // Re-sort by requested metric (profit or winRate override initial sort)
    if (sortBy === "profit") {
      leaderboardWithStats.sort((a, b) => b.totalProfit - a.totalProfit);
    } else if (sortBy === "winRate") {
      leaderboardWithStats.sort((a, b) => b.winRate - a.winRate);
    }

    // Add ranks after final sorting
    const leaderboard = leaderboardWithStats.map((user, index) => ({
      ...user,
      rank: index + 1,
    }));

    res.json(leaderboard);
  } catch (error) {
    console.error("Error fetching leaderboard:", error);
    res.status(500).json({ error: "Failed to fetch leaderboard" });
  }
});

// Get user profile stats
router.get("/user/:address", async (req, res) => {
  try {
    const { address } = req.params;

    // Get user's trades
    const trades = await Trade.find({ trader: address });

    if (trades.length === 0) {
      return res.json({
        address,
        totalTrades: 0,
        totalVolume: 0,
        marketsParticipated: 0,
        totalProfit: 0,
        winRate: 0,
        avgTradeSize: 0,
        rank: null,
        recentTrades: [],
        badges: [],
      });
    }

    // Calculate stats
    const totalTrades = trades.length;
    const totalVolume = trades.reduce((sum, t) => sum + t.cost, 0);
    const uniqueMarkets = [...new Set(trades.map((t) => t.marketId))];
    const marketsParticipated = uniqueMarkets.length;
    const avgTradeSize = totalVolume / totalTrades;

    // Get recent trades with market details
    const recentTrades = await Promise.all(
      trades
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, 10)
        .map(async (trade) => {
          const market = await Market.findOne({ marketId: trade.marketId });
          return {
            ...trade.toObject(),
            marketStatement: market?.statement || "Unknown",
            marketCategory: market?.category || "other",
          };
        })
    );

    // Calculate badges
    const badges = [];
    if (totalTrades >= 100) badges.push({ name: "Veteran Trader", icon: "🎖️" });
    if (totalTrades >= 10) badges.push({ name: "Active Trader", icon: "⚡" });
    if (marketsParticipated >= 50)
      badges.push({ name: "Explorer", icon: "🗺️" });
    if (totalVolume >= 1000000000000)
      badges.push({ name: "Whale", icon: "🐋" }); // 1000 SUI

    // Get user's rank
    const allUsers = await Trade.aggregate([
      {
        $group: {
          _id: "$trader",
          totalVolume: { $sum: "$cost" },
        },
      },
      { $sort: { totalVolume: -1 } },
    ]);

    const rank = allUsers.findIndex((u) => u._id === address) + 1;

    // Calculate profit and win rate
    const profitStats = await calculateProfitAndWinRate(address);

    res.json({
      address,
      totalTrades,
      totalVolume,
      marketsParticipated,
      totalProfit: profitStats.totalProfit,
      winRate: profitStats.winRate,
      marketsWon: profitStats.marketsWon,
      marketsLost: profitStats.marketsLost,
      marketsResolved: profitStats.marketsResolved,
      avgTradeSize,
      rank: rank || null,
      recentTrades,
      badges,
    });
  } catch (error) {
    console.error("Error fetching user stats:", error);
    res.status(500).json({ error: "Failed to fetch user stats" });
  }
});

// Get top traders in last 24h
router.get("/trending-traders", async (req, res) => {
  try {
    const limit = parseInt(req.query.limit as string) || 10;
    const hoursAgo = 24;
    const cutoffTime = Date.now() - hoursAgo * 60 * 60 * 1000;

    const trendingTraders = await Trade.aggregate([
      { $match: { timestamp: { $gte: cutoffTime } } },
      {
        $group: {
          _id: "$trader",
          tradeCount: { $sum: 1 },
          volume: { $sum: "$cost" },
        },
      },
      { $sort: { volume: -1 } },
      { $limit: limit },
      {
        $project: {
          address: "$_id",
          tradeCount24h: "$tradeCount",
          volume24h: "$volume",
        },
      },
    ]);

    res.json(trendingTraders);
  } catch (error) {
    console.error("Error fetching trending traders:", error);
    res.status(500).json({ error: "Failed to fetch trending traders" });
  }
});

// Get category-specific leaderboard
router.get("/category/:category", async (req, res) => {
  try {
    const { category } = req.params;
    const limit = parseInt(req.query.limit as string) || 50;

    // Get markets in this category
    const markets = await Market.find({ category });
    const marketIds = markets.map((m) => m.marketId);

    // Get traders in these markets
    const categoryLeaderboard = await Trade.aggregate([
      { $match: { marketId: { $in: marketIds } } },
      {
        $group: {
          _id: "$trader",
          totalTrades: { $sum: 1 },
          totalVolume: { $sum: "$cost" },
        },
      },
      { $sort: { totalVolume: -1 } },
      { $limit: limit },
      {
        $project: {
          address: "$_id",
          totalTrades: 1,
          totalVolume: 1,
        },
      },
    ]);

    // Add ranks
    const leaderboard = categoryLeaderboard.map((user, index) => ({
      ...user,
      rank: index + 1,
      category,
    }));

    res.json(leaderboard);
  } catch (error) {
    console.error("Error fetching category leaderboard:", error);
    res.status(500).json({ error: "Failed to fetch category leaderboard" });
  }
});

// Helper function to calculate profit and win rate
async function calculateProfitAndWinRate(address: string): Promise<{
  totalProfit: number;
  winRate: number;
  marketsWon: number;
  marketsLost: number;
  marketsResolved: number;
}> {
  try {
    // Get all resolved positions for this user
    const resolvedPositions = await Position.find({
      trader: address,
      marketStatus: "resolved",
    });

    if (resolvedPositions.length === 0) {
      return {
        totalProfit: 0,
        winRate: 0,
        marketsWon: 0,
        marketsLost: 0,
        marketsResolved: 0,
      };
    }

    // Group positions by market to handle users with multiple positions in same market
    const marketResults = new Map<string, number>();

    for (const position of resolvedPositions) {
      // Get market outcome
      const market = await Market.findOne({ marketId: position.marketId });

      if (!market || !market.isResolved) {
        continue;
      }

      // Calculate realized profit for this position
      let realizedProfit = 0;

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
          // Convert from MIST to SUI for consistency
          const costValue =
            position.totalCost > 1000
              ? position.totalCost / 1_000_000_000
              : position.totalCost;
          realizedProfit = -costValue;
        } else {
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
      }

      if (userWon) {
        // User won - they get their shares redeemed at face value (1 SUI per share)
        // Profit = redemption value - cost
        // Note: shares and totalCost are stored in MIST, but profit calculation should be consistent
        // If shares/totalCost are already in SUI, use as-is; otherwise convert
        const sharesValue =
          position.shares > 1000
            ? position.shares / 1_000_000_000
            : position.shares;
        const costValue =
          position.totalCost > 1000
            ? position.totalCost / 1_000_000_000
            : position.totalCost;
        realizedProfit = sharesValue - costValue;
      } else if (realizedProfit === 0) {
        // User lost - they lose their entire investment
        const costValue =
          position.totalCost > 1000
            ? position.totalCost / 1_000_000_000
            : position.totalCost;
        realizedProfit = -costValue;
      }

      // Aggregate profit per market (in case user has multiple positions)
      const currentProfit = marketResults.get(position.marketId) || 0;
      marketResults.set(position.marketId, currentProfit + realizedProfit);
    }

    // Calculate totals
    let totalProfit = 0;
    let marketsWon = 0;
    let marketsLost = 0;

    for (const profit of marketResults.values()) {
      totalProfit += profit;
      if (profit > 0) {
        marketsWon++;
      } else if (profit < 0) {
        marketsLost++;
      }
      // If profit === 0, market is a tie (not counted as won or lost)
    }

    const marketsResolved = marketResults.size;
    const winRate =
      marketsResolved > 0 ? (marketsWon / marketsResolved) * 100 : 0;

    return {
      totalProfit,
      winRate: Math.round(winRate * 10) / 10, // Round to 1 decimal
      marketsWon,
      marketsLost,
      marketsResolved,
    };
  } catch (error) {
    console.error("Error calculating profit/win rate:", error);
    return {
      totalProfit: 0,
      winRate: 0,
      marketsWon: 0,
      marketsLost: 0,
      marketsResolved: 0,
    };
  }
}

export default router;
