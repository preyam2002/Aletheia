import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import UserStats from '@/lib/models/UserStats';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    await connectToDatabase();
    const { address } = await params;

    const stats = await UserStats.findOne({ userAddress: address });

    if (!stats) {
      return NextResponse.json({
        userAddress: address,
        totalTrades: 0,
        totalVolume: 0,
        totalProfit: 0,
        marketsTraded: 0,
        marketsWon: 0,
        marketsLost: 0,
        winRate: 0,
        averageReturn: 0,
        categoryBreakdown: [],
        lastUpdated: Date.now(),
      });
    }

    const obj = stats.toObject ? stats.toObject() : stats;
    return NextResponse.json(obj);
  } catch (error) {
    console.error('Error fetching user stats:', error);
    return NextResponse.json({ error: 'Failed to fetch user stats' }, { status: 500 });
  }
}
