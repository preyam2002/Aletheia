import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import Trade from '@/lib/models/Trade';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '10');

    const topTraders = await Trade.aggregate([
      { $group: { _id: '$trader', totalVolume: { $sum: '$cost' }, tradeCount: { $sum: 1 } } },
      { $sort: { totalVolume: -1 } },
      { $limit: limit },
      { $project: { address: '$_id', totalVolume: 1, tradeCount: 1 } },
    ]);

    return NextResponse.json(topTraders);
  } catch (error) {
    console.error('Error fetching top traders:', error);
    return NextResponse.json({ error: 'Failed to fetch top traders' }, { status: 500 });
  }
}
