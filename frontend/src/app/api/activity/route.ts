import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import Trade from '@/lib/models/Trade';
import Market from '@/lib/models/Market';

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const since = searchParams.get('since');
    const marketId = searchParams.get('marketId');
    const limit = parseInt(searchParams.get('limit') || '20');

    const query: Record<string, unknown> = {};
    
    if (since) {
      query.timestamp = { $gt: parseInt(since) };
    }
    
    if (marketId) {
      query.marketId = marketId;
    }

    const trades = await Trade.find(query)
      .sort({ timestamp: -1 })
      .limit(limit);

    const marketIds = [...new Set(trades.map(t => t.marketId))];
    const markets = await Market.find({ marketId: { $in: marketIds } });
    const marketMap = new Map(markets.map(m => [m.marketId, m]));

    const events = trades.map(trade => ({
      type: 'trade_executed',
      marketId: trade.marketId,
      trader: trade.trader,
      side: trade.outcomeIndex === 0 ? 'yes' : 'no',
      amount: trade.quantity,
      newProbability: trade.probabilityAfter,
      timestamp: trade.timestamp,
      market: marketMap.get(trade.marketId),
    }));

    const latestTrade = trades[0];
    const latestTimestamp = latestTrade ? latestTrade.timestamp : Date.now();

    return NextResponse.json({
      events,
      timestamp: latestTimestamp,
    });
  } catch (error) {
    console.error('Error fetching activity:', error);
    return NextResponse.json({ error: 'Failed to fetch activity' }, { status: 500 });
  }
}
