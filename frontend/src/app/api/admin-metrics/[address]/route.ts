import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import Market from '@/lib/models/Market';
import Trade from '@/lib/models/Trade';
import { User } from '@/lib/models/User';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    await connectToDatabase();
    const { address } = await params;

    const totalMarkets = await Market.countDocuments();
    const activeMarkets = await Market.countDocuments({ isResolved: false });
    const resolvedMarkets = await Market.countDocuments({ isResolved: true });

    const totalTrades = await Trade.countDocuments();
    const totalUsers = await User.countDocuments();

    const volumeResult = await Trade.aggregate([
      { $group: { _id: null, totalVolume: { $sum: '$cost' } } }
    ]);
    const totalVolume = volumeResult[0]?.totalVolume || 0;

    const markets = await Market.find({ isResolved: false });
    const upcomingResolutions = markets
      .filter(m => m.resolveTime)
      .sort((a, b) => a.resolveTime - b.resolveTime)
      .slice(0, 10);

    return NextResponse.json({
      totalMarkets,
      activeMarkets,
      resolvedMarkets,
      totalTrades,
      totalUsers,
      totalVolume,
      upcomingResolutions,
    });
  } catch (error) {
    console.error('Error fetching admin metrics:', error);
    return NextResponse.json({ error: 'Failed to fetch metrics' }, { status: 500 });
  }
}
