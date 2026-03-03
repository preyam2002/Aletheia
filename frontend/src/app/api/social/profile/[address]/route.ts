import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { User } from '@/lib/models/User';
import Trade from '@/lib/models/Trade';
import { Position } from '@/lib/models/Position';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    await connectToDatabase();
    const { address } = await params;

    let user = await User.findOne({ address });
    
    if (!user) {
      user = new User({ address });
      await user.save();
    }

    const trades = await Trade.find({ trader: address });
    const positions = await Position.find({ trader: address, marketStatus: 'resolved' });

    const totalTrades = trades.length;
    const totalVolume = trades.reduce((sum, t) => sum + t.cost, 0);
    const uniqueMarkets = [...new Set(trades.map(t => t.marketId))];

    return NextResponse.json({
      address: user.address,
      username: user.username,
      totalTrades,
      totalVolume,
      marketsParticipated: uniqueMarkets.length,
      resolvedPositions: positions.length,
      createdAt: user.createdAt,
    });
  } catch (error) {
    console.error('Error fetching profile:', error);
    return NextResponse.json({ error: 'Failed to fetch profile' }, { status: 500 });
  }
}
