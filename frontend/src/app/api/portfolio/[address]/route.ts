import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Position } from '@/lib/models/Position';
import Market from '@/lib/models/Market';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    await connectToDatabase();
    const { address } = await params;
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');

    const query: Record<string, unknown> = { trader: address };
    
    if (status) {
      query.marketStatus = status;
    }

    const positions = await Position.find(query).sort({ updatedAt: -1 });

    const marketIds = positions.map(p => p.marketId);
    const markets = await Market.find({ marketId: { $in: marketIds } });
    const marketMap = new Map(markets.map(m => [m.marketId, m]));

    const positionsWithMarkets = positions.map(position => ({
      ...position.toObject(),
      market: marketMap.get(position.marketId),
    }));

    return NextResponse.json(positionsWithMarkets);
  } catch (error) {
    console.error('Error fetching portfolio:', error);
    return NextResponse.json({ error: 'Failed to fetch portfolio' }, { status: 500 });
  }
}
