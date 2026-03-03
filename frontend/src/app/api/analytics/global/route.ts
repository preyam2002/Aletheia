import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import Market from '@/lib/models/Market';
import Trade from '@/lib/models/Trade';
import { User } from '@/lib/models/User';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();

    const totalMarkets = await Market.countDocuments();
    const activeMarkets = await Market.countDocuments({ isResolved: false });
    const resolvedMarkets = await Market.countDocuments({ isResolved: true });

    const totalTrades = await Trade.countDocuments();
    const totalUsers = await User.countDocuments();

    const volumeResult = await Trade.aggregate([
      { $group: { _id: null, totalVolume: { $sum: '$cost' } } }
    ]);
    const totalVolume = volumeResult[0]?.totalVolume || 0;

    const volume24hResult = await Trade.aggregate([
      { $match: { timestamp: { $gte: Date.now() - 24 * 60 * 60 * 1000 } } },
      { $group: { _id: null, volume24h: { $sum: '$cost' }, trades24h: { $sum: 1 } } }
    ]);
    const volume24h = volume24hResult[0]?.volume24h || 0;
    const trades24h = volume24hResult[0]?.trades24h || 0;

    return NextResponse.json({
      totalMarkets,
      activeMarkets,
      resolvedMarkets,
      totalTrades,
      totalUsers,
      totalVolume,
      volume24h,
      trades24h,
    });
  } catch (error) {
    console.error('Error fetching global analytics:', error);
    return NextResponse.json({ error: 'Failed to fetch analytics' }, { status: 500 });
  }
}
