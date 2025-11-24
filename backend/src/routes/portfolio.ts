import express from "express";
import { Position } from "../models/Position";
import type { IPosition } from "../models/Position";
import Trade from "../models/Trade";
import Market from "../models/Market";
import ProbabilitySnapshot from "../models/ProbabilitySnapshot";
import type { Document } from "mongoose";
import { getActualPositionValue } from "../lib/positionValue";

interface PositionWithCurrentPrice extends Omit<IPosition, keyof Document> {
  currentPrice: number;
  currentValue: number;
  unrealizedPnL: number;
}

const router = express.Router();

// Configuration
const SUI_RPC_URL =
  process.env.SUI_RPC_URL || "https://fullnode.testnet.sui.io:443";
const PACKAGE_ID = process.env.PACKAGE_ID || "";

// Get user's portfolio with P/L calculations
router.get("/", async (req, res) => {
  try {
    const { address } = req.query;

    if (!address) {
      return res.status(400).json({ error: "Wallet address required" });
    }

    console.log(`[Portfolio] Fetching portfolio for address: ${address}`);

    // Get all positions for this user
    let positions = await Position.find({
      trader: address as string,
      shares: { $gt: 0 },
    })
      .sort({ lastUpdated: -1 })
      .lean();

    console.log(`[Portfolio] Found ${positions.length} positions in database`);

    // Convert MIST to SUI if needed
    positions = positions.map((pos) => {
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

    // If no positions exist, build from trades
    if (positions.length === 0) {
      console.log(`[Portfolio] Building positions from trades...`);
      positions = (await buildPositionsFromTrades(
        address as string
      )) as typeof positions;
      console.log(
        `[Portfolio] Built ${positions.length} positions from trades`
      );
    }

    // Add current prices and P/L
    const positionsWithPrices = await Promise.all(
      positions.map(async (position) => {
        try {
          const [market, latestProb] = await Promise.all([
            Market.findOne({ marketId: position.marketId }).lean(),
            ProbabilitySnapshot.findOne({ marketId: position.marketId })
              .sort({ timestamp: -1 })
              .lean(),
          ]);

          if (market && latestProb) {
            let currentPrice = 0;

            // For resolved markets, use the actual outcome instead of probability
            if (market.isResolved) {
              // Market is resolved - check if position matches winning outcome
              // Check market type first to properly handle multi-outcome markets
              if (
                market.marketType === "multi-outcome" ||
                (market.outcomeCount && market.outcomeCount > 2)
              ) {
                // Multi-outcome market
                const outcomeIndex = position.outcomeIndex ?? 0;
                if (market.winningOutcomeIndex !== undefined) {
                  // Position wins if its outcome index matches the winning outcome
                  currentPrice =
                    outcomeIndex === market.winningOutcomeIndex ? 1.0 : 0.0;
                } else {
                  // Market resolved but no winning outcome - assume no payout
                  currentPrice = 0.0;
                }
              } else {
                // Binary market
                const marketOutcome =
                  market.outcome !== undefined
                    ? market.outcome
                    : market.winningOutcomeIndex === 0
                    ? true
                    : market.winningOutcomeIndex === 1
                    ? false
                    : undefined;

                if (marketOutcome !== undefined) {
                  // Position wins if it matches the outcome
                  const positionWon =
                    (position.position === "YES" && marketOutcome === true) ||
                    (position.position === "NO" && marketOutcome === false);
                  currentPrice = positionWon ? 1.0 : 0.0;
                } else {
                  // Market resolved but no clear outcome - assume no payout
                  currentPrice = 0.0;
                }
              }
            } else {
              // Market not resolved - use probability snapshot
              // Check what probability data is available first (more reliable than market type)
              if (
                latestProb.outcomeProbabilities &&
                latestProb.outcomeProbabilities.length > 0
              ) {
                // Multi-outcome market - use outcomeProbabilities
                const outcomeIndex = position.outcomeIndex ?? 0;
                if (outcomeIndex < latestProb.outcomeProbabilities.length) {
                  currentPrice =
                    latestProb.outcomeProbabilities[outcomeIndex] / 10000;
                } else {
                  currentPrice = 1 / (latestProb.outcomeCount || 2) / 10000;
                }
              } else if (latestProb.probabilityYes !== undefined) {
                // Binary market - use probabilityYes
                // Check outcomeIndex first if available, then fall back to position string
                let isYesPosition = false;
                if (position.outcomeIndex !== undefined) {
                  isYesPosition = position.outcomeIndex === 0;
                } else {
                  isYesPosition = position.position === "YES";
                }
                currentPrice = isYesPosition
                  ? latestProb.probabilityYes / 10000
                  : (10000 - latestProb.probabilityYes) / 10000;
              }
            }

            const sharesInSui =
              position.shares > 1000
                ? position.shares / 1_000_000_000
                : position.shares;
            const totalCostInSui =
              position.totalCost > 1000
                ? position.totalCost / 1_000_000_000
                : position.totalCost;

            // Get actual position value from on-chain calculation (cached)
            // For resolved markets, value is simply shares * price (which is 1.0 or 0.0)
            let currentValue = sharesInSui * currentPrice; // Fallback to approximation

            if (PACKAGE_ID && !market.isResolved) {
              const outcomeIndex =
                position.outcomeIndex ?? (position.position === "YES" ? 0 : 1);
              const onChainValue = await getActualPositionValue(
                SUI_RPC_URL,
                position.marketId,
                address as string,
                outcomeIndex,
                PACKAGE_ID
              );

              if (onChainValue && onChainValue.afterFee > 0) {
                // Use actual on-chain value (convert from MIST to SUI)
                currentValue = onChainValue.afterFee / 1_000_000_000;
              }
            }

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
              marketStatus: market.isResolved
                ? "resolved"
                : isActive
                ? "active"
                : "closed",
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
      totalPositions: positionsWithPrices.length,
      totalInvested: positionsWithPrices.reduce(
        (sum: number, p) =>
          sum + ((p as PositionWithCurrentPrice).totalCost || 0),
        0
      ),
      currentValue: positionsWithPrices.reduce(
        (sum: number, p) =>
          sum + ((p as PositionWithCurrentPrice).currentValue || 0),
        0
      ),
      unrealizedPnL: positionsWithPrices.reduce(
        (sum: number, p) =>
          sum + ((p as PositionWithCurrentPrice).unrealizedPnL || 0),
        0
      ),
    };

    res.json({
      positions: positionsWithPrices,
      summary,
    });
  } catch (error) {
    console.error("Error fetching portfolio:", error);
    res.status(500).json({ error: "Failed to fetch portfolio" });
  }
});

// Get position history (closed positions)
router.get("/history", async (req, res) => {
  try {
    const { address, limit = 50, skip = 0 } = req.query;

    if (!address) {
      return res.status(400).json({ error: "Wallet address required" });
    }

    const closedPositions = await Position.find({
      trader: address as string,
      marketStatus: { $in: ["closed", "resolved"] },
    })
      .sort({ lastUpdated: -1 })
      .limit(Number(limit))
      .skip(Number(skip))
      .lean();

    const total = await Position.countDocuments({
      trader: address as string,
      marketStatus: { $in: ["closed", "resolved"] },
    });

    res.json({
      positions: closedPositions,
      total,
      hasMore: total > Number(skip) + closedPositions.length,
    });
  } catch (error) {
    console.error("Error fetching position history:", error);
    res.status(500).json({ error: "Failed to fetch position history" });
  }
});

// Get specific position details
router.get("/:marketId", async (req, res) => {
  try {
    const { marketId } = req.params;
    const { address } = req.query;

    if (!address) {
      return res.status(400).json({ error: "Wallet address required" });
    }

    // Try to find positions in database
    let positions = await Position.find({
      trader: address as string,
      marketId,
    }).lean();

    // If no positions found, build from trades
    if (positions.length === 0) {
      const allPositions = await buildPositionsFromTrades(address as string);
      const filtered = allPositions.filter((p) => p.marketId === marketId);
      positions = filtered as typeof positions;
    }

    // Convert MIST to SUI
    positions = positions.map((pos) => {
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

    // Add current prices and values (similar to main portfolio route)
    const positionsWithValues = await Promise.all(
      positions.map(async (position) => {
        try {
          const [market, latestProb] = await Promise.all([
            Market.findOne({ marketId: position.marketId }).lean(),
            ProbabilitySnapshot.findOne({ marketId: position.marketId })
              .sort({ timestamp: -1 })
              .lean(),
          ]);

          if (market && latestProb) {
            let currentPrice = 0;

            // For resolved markets, use the actual outcome instead of probability
            if (market.isResolved) {
              // Market is resolved - check if position matches winning outcome
              // Check market type first to properly handle multi-outcome markets
              if (
                market.marketType === "multi-outcome" ||
                (market.outcomeCount && market.outcomeCount > 2)
              ) {
                // Multi-outcome market
                const outcomeIndex = position.outcomeIndex ?? 0;
                if (market.winningOutcomeIndex !== undefined) {
                  // Position wins if its outcome index matches the winning outcome
                  currentPrice =
                    outcomeIndex === market.winningOutcomeIndex ? 1.0 : 0.0;
                } else {
                  // Market resolved but no winning outcome - assume no payout
                  currentPrice = 0.0;
                }
              } else {
                // Binary market
                const marketOutcome =
                  market.outcome !== undefined
                    ? market.outcome
                    : market.winningOutcomeIndex === 0
                    ? true
                    : market.winningOutcomeIndex === 1
                    ? false
                    : undefined;

                if (marketOutcome !== undefined) {
                  // Position wins if it matches the outcome
                  const positionWon =
                    (position.position === "YES" && marketOutcome === true) ||
                    (position.position === "NO" && marketOutcome === false);
                  currentPrice = positionWon ? 1.0 : 0.0;
                } else {
                  // Market resolved but no clear outcome - assume no payout
                  currentPrice = 0.0;
                }
              }
            } else {
              // Market not resolved - use probability snapshot
              // Check what probability data is available first (more reliable than market type)
              if (
                latestProb.outcomeProbabilities &&
                latestProb.outcomeProbabilities.length > 0
              ) {
                // Multi-outcome market - use outcomeProbabilities
                const outcomeIndex = position.outcomeIndex ?? 0;
                if (outcomeIndex < latestProb.outcomeProbabilities.length) {
                  currentPrice =
                    latestProb.outcomeProbabilities[outcomeIndex] / 10000;
                } else {
                  currentPrice = 1 / (latestProb.outcomeCount || 2) / 10000;
                }
              } else if (latestProb.probabilityYes !== undefined) {
                // Binary market - use probabilityYes
                // Check outcomeIndex first if available, then fall back to position string
                let isYesPosition = false;
                if (position.outcomeIndex !== undefined) {
                  isYesPosition = position.outcomeIndex === 0;
                } else {
                  isYesPosition = position.position === "YES";
                }
                currentPrice = isYesPosition
                  ? latestProb.probabilityYes / 10000
                  : (10000 - latestProb.probabilityYes) / 10000;
              }
            }

            const sharesInSui = position.shares;
            const totalCostInSui = position.totalCost;

            // Get actual position value from on-chain calculation (cached)
            // For resolved markets, value is simply shares * price (which is 1.0 or 0.0)
            let currentValue = sharesInSui * currentPrice; // Fallback to approximation

            if (PACKAGE_ID && !market.isResolved) {
              const outcomeIndex =
                position.outcomeIndex ?? (position.position === "YES" ? 0 : 1);
              const onChainValue = await getActualPositionValue(
                SUI_RPC_URL,
                position.marketId,
                address as string,
                outcomeIndex,
                PACKAGE_ID
              );

              if (onChainValue && onChainValue.afterFee > 0) {
                // Use actual on-chain value (convert from MIST to SUI)
                currentValue = onChainValue.afterFee / 1_000_000_000;
              }
            }

            const unrealizedPnL = currentValue - totalCostInSui;

            return {
              ...position,
              currentPrice,
              currentValue,
              unrealizedPnL,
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

    res.json({ positions: positionsWithValues });
  } catch (error) {
    console.error("Error fetching position:", error);
    res.status(500).json({ error: "Failed to fetch position" });
  }
});

// Update position (recalculate from trades)
router.post("/recalculate", async (req, res) => {
  try {
    const { address } = req.body;

    if (!address) {
      return res.status(400).json({ error: "Wallet address required" });
    }

    const positions = await buildPositionsFromTrades(address);

    res.json({
      message: "Positions recalculated successfully",
      count: positions.length,
    });
  } catch (error) {
    console.error("Error recalculating positions:", error);
    res.status(500).json({ error: "Failed to recalculate positions" });
  }
});

// Helper function to build positions from trade history
async function buildPositionsFromTrades(address: string) {
  const trades = await Trade.find({ trader: address })
    .sort({ timestamp: 1 })
    .lean();

  interface PositionData {
    trader: string;
    marketId: string;
    statement: string;
    category?: string;
    position: string;
    outcomeIndex?: number;
    shares: number;
    totalCost: number;
    avgEntryPrice: number;
    currentPrice: number;
    unrealizedPnL: number;
    marketStatus: "active" | "closed" | "resolved";
    lastUpdated: Date;
  }
  const positionMap = new Map<string, PositionData>();

  for (const trade of trades) {
    const market = await Market.findOne({ marketId: trade.marketId }).lean();

    let positionSide: string;
    if (market && market.outcomeCount && market.outcomeCount > 2) {
      positionSide =
        market.outcomes && market.outcomes[trade.outcomeIndex]
          ? market.outcomes[trade.outcomeIndex]
          : `Outcome ${trade.outcomeIndex}`;
    } else {
      positionSide = trade.outcomeIndex === 0 ? "YES" : "NO";
    }

    const key = `${trade.marketId}-${positionSide}`;

    if (!positionMap.has(key)) {
      const now = Date.now();
      const isActive = market && !market.isResolved && now < market.closeTime;

      const posData: PositionData = {
        trader: address,
        marketId: trade.marketId,
        statement: market?.statement || "",
        category: market?.category || "",
        position: positionSide,
        shares: 0,
        totalCost: 0,
        avgEntryPrice: 0,
        currentPrice: 0,
        unrealizedPnL: 0,
        marketStatus: market?.isResolved
          ? "resolved"
          : isActive
          ? "active"
          : "closed",
        lastUpdated: new Date(trade.timestamp),
      };

      if (market && market.outcomeCount && market.outcomeCount > 2) {
        posData.outcomeIndex = trade.outcomeIndex;
      }

      positionMap.set(key, posData);
    }

    const position = positionMap.get(key);
    if (!position) continue;

    // Convert from MIST to SUI
    const tradeQuantityInSui = trade.quantity / 1_000_000_000;
    const tradeCostInSui = trade.cost / 1_000_000_000;

    if (trade.isSell) {
      // Sell trade: reduce shares and cost proportionally
      if (position.shares > 0) {
        const sharesRatio = Math.min(1, tradeQuantityInSui / position.shares);
        position.shares = Math.max(0, position.shares - tradeQuantityInSui);
        position.totalCost = Math.max(
          0,
          position.totalCost * (1 - sharesRatio)
        );
        if (position.shares > 0) {
          position.avgEntryPrice = position.totalCost / position.shares;
        } else {
          position.avgEntryPrice = 0;
        }
      }
    } else {
      // Buy trade: add shares and cost
      position.totalCost += tradeCostInSui;
      position.shares += tradeQuantityInSui;
      if (position.shares > 0) {
        position.avgEntryPrice = position.totalCost / position.shares;
      }
    }
    position.lastUpdated = new Date(trade.timestamp);
  }

  // Save positions to database
  const positions = Array.from(positionMap.values()).filter(
    (p) => p.shares > 0
  );

  for (const position of positions) {
    const query: any = {
      trader: address,
      marketId: position.marketId,
      position: position.position,
    };

    if (position.outcomeIndex !== undefined) {
      query.outcomeIndex = position.outcomeIndex;
    }

    await Position.findOneAndUpdate(query, position, {
      upsert: true,
      new: true,
    });
  }

  return positions;
}

export default router;
