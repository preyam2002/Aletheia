import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import Trade from '@/lib/models/Trade';
import Market from '@/lib/models/Market';
import { Position } from '@/lib/models/Position';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    await connectToDatabase();
    const { address } = await params;

    const trades = await Trade.find({ trader: address }).sort({ timestamp: 1 });
    
    let totalCost = 0;
    const marketCosts: Record<string, number> = {};

    for (const trade of trades) {
      if (trade.isSell) {
        marketCosts[trade.marketId] = (marketCosts[trade.marketId] || 0) - trade.cost;
        totalCost -= trade.cost;
      } else {
        marketCosts[trade.marketId] = (marketCosts[trade.marketId] || 0) + trade.cost;
        totalCost += trade.cost;
      }
    }

    const allPositions = await Position.find({ trader: address });
    const marketIds = new Set<string>();
    allPositions.forEach(p => marketIds.add(p.marketId));
    trades.forEach(t => marketIds.add(t.marketId));

    const markets = await Market.find({ marketId: { $in: Array.from(marketIds) } });
    const marketMap = new Map(markets.map(m => [m.marketId, m]));

    const resolvedPositions = allPositions.filter(pos => {
      const market = marketMap.get(pos.marketId);
      return market && market.isResolved;
    });

    let totalEarnings = 0;
    const earningsHistory = [];
    const marketResults = new Map();

    for (const position of resolvedPositions) {
      const market = marketMap.get(position.marketId);
      if (!market || !market.isResolved) continue;

      let userWon = false;
      if (market.winningOutcomeIndex !== undefined && position.outcomeIndex !== undefined) {
        userWon = position.outcomeIndex === market.winningOutcomeIndex;
      } else if (market.outcome !== undefined) {
        const marketOutcome = market.outcome;
        if (position.outcomeIndex !== undefined) {
          userWon = (position.outcomeIndex === 0 && marketOutcome === true) ||
                    (position.outcomeIndex === 1 && marketOutcome === false);
        } else {
          userWon = (position.position === 'YES' && marketOutcome === true) ||
                    (position.position === 'NO' && marketOutcome === false);
        }
      }

      let earnings = 0;
      if (userWon && position.shares > 0) {
        earnings = position.shares;
      }

      const costFromTrades = (marketCosts[position.marketId] || 0) / 1_000_000_000;
      const costInSui = position.totalCost;
      const finalCost = position.shares > 0 
        ? (costFromTrades > 0 ? costFromTrades : costInSui > 0 ? costInSui : 0)
        : costFromTrades;

      const existing = marketResults.get(position.marketId);
      if (existing) {
        existing.earnings += earnings;
        existing.cost += costInSui;
        existing.net = existing.earnings - existing.cost;
      } else if (position.shares > 0 && (finalCost > 0 || earnings > 0)) {
        marketResults.set(position.marketId, {
          cost: finalCost,
          earnings,
          net: earnings - finalCost,
          statement: position.statement || market?.statement,
          resolveTime: market?.resolveTime || market?.createdAt,
        });
      }
    }

    for (const [marketId, result] of marketResults.entries()) {
      const market = marketMap.get(marketId);
      if (market && market.isResolved) {
        totalEarnings += result.earnings;
      }
      earningsHistory.push({
        timestamp: result.resolveTime,
        marketId,
        statement: result.statement,
        cost: result.cost,
        earnings: result.earnings,
        net: result.net,
        cumulative: 0,
      });
    }

    earningsHistory.sort((a, b) => a.timestamp - b.timestamp);
    let runningCumulative = 0;
    for (const entry of earningsHistory) {
      runningCumulative += entry.net;
      entry.cumulative = runningCumulative;
    }

    return NextResponse.json({
      address,
      totalCost: totalCost / 1_000_000_000,
      totalEarnings,
      netProfit: totalEarnings - (earningsHistory.filter(e => e.timestamp).reduce((sum, e) => sum + e.cost, 0)),
      earningsHistory,
      totalTrades: trades.length,
    });
  } catch (error) {
    console.error('Error fetching earnings:', error);
    return NextResponse.json({ error: 'Failed to fetch earnings' }, { status: 500 });
  }
}
