import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Position } from '@/lib/models/Position';
import Market from '@/lib/models/Market';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const address = searchParams.get('address');
    const marketId = searchParams.get('marketId');

    if (!address) {
      return NextResponse.json({ error: 'Address required' }, { status: 400 });
    }

    const query: Record<string, unknown> = { trader: address };
    if (marketId) {
      query.marketId = marketId;
    }

    const positions = await Position.find(query).sort({ updatedAt: -1 });

    if (marketId) {
      return NextResponse.json(positions);
    }

    const marketIds = [...new Set(positions.map(p => p.marketId))];
    const markets = await Market.find({ marketId: { $in: marketIds } });
    const marketMap = new Map(markets.map(m => [m.marketId, m]));

    const positionsWithMarkets = positions.map(pos => ({
      ...pos.toObject(),
      market: marketMap.get(pos.marketId),
    }));

    return NextResponse.json(positionsWithMarkets);
  } catch (error) {
    console.error('Error fetching portfolio:', error);
    return NextResponse.json({ error: 'Failed to fetch portfolio' }, { status: 500 });
  }
}
