import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import Trade from '@/lib/models/Trade';
import Market from '@/lib/models/Market';
import { Position } from '@/lib/models/Position';

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const path = request.nextUrl.pathname;

    if (path.includes('/global')) {
      const limit = parseInt(searchParams.get('limit') || '100');
      const sortBy = searchParams.get('sortBy') || 'volume';

      const userStats = await Trade.aggregate([
        { $group: { _id: '$trader', totalTrades: { $sum: 1 }, totalVolume: { $sum: '$cost' }, marketsParticipated: { $addToSet: '$marketId' } } },
        { $project: { address: '$_id', totalTrades: 1, totalVolume: 1, marketsParticipated: { $size: '$marketsParticipated' }, avgTradeSize: { $cond: { if: { $gt: ['$totalTrades', 0] }, then: { $divide: ['$totalVolume', '$totalTrades'] }, else: 0 } } } },
        { $sort: sortBy === 'trades' ? { totalTrades: -1 } : sortBy === 'markets' ? { marketsParticipated: -1 } : { totalVolume: -1 } },
        { $limit: limit },
      ]);

      return NextResponse.json(userStats);
    }

    if (path.includes('/user/')) {
      const address = path.split('/user/')[1];
      const trades = await Trade.find({ trader: address });

      if (trades.length === 0) {
        return NextResponse.json({ address, totalTrades: 0, totalVolume: 0, marketsParticipated: 0, totalProfit: 0, winRate: 0, rank: null });
      }

      const totalTrades = trades.length;
      const totalVolume = trades.reduce((sum, t) => sum + t.cost, 0);
      const uniqueMarkets = [...new Set(trades.map(t => t.marketId))];
      const marketsParticipated = uniqueMarkets.length;
      const avgTradeSize = totalVolume / totalTrades;

      const allUsers = await Trade.aggregate([
        { $group: { _id: '$trader', totalVolume: { $sum: '$cost' } } },
        { $sort: { totalVolume: -1 } },
      ]);

      const rank = allUsers.findIndex(u => u._id === address) + 1;

      return NextResponse.json({ address, totalTrades, totalVolume, marketsParticipated, avgTradeSize, rank });
    }

    if (path.includes('/trending-traders')) {
      const limit = parseInt(searchParams.get('limit') || '10');
      const cutoffTime = Date.now() - 24 * 60 * 60 * 1000;

      const trendingTraders = await Trade.aggregate([
        { $match: { timestamp: { $gte: cutoffTime } } },
        { $group: { _id: '$trader', tradeCount: { $sum: 1 }, volume: { $sum: '$cost' } } },
        { $sort: { volume: -1 } },
        { $limit: limit },
        { $project: { address: '$_id', tradeCount24h: '$tradeCount', volume24h: '$volume' } },
      ]);

      return NextResponse.json(trendingTraders);
    }

    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed to fetch' }, { status: 500 });
  }
}
