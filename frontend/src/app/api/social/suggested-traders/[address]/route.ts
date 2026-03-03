import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { User } from '@/lib/models/User';
import Trade from '@/lib/models/Trade';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    await connectToDatabase();
    const { address } = await params;
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '15');

    const userTrades = await Trade.find({ trader: address }).limit(50);
    const marketIds = [...new Set(userTrades.map(t => t.marketId))];
    const categories = [...new Set(
      userTrades.map(t => t.marketId).filter(Boolean)
    )].slice(0, 5);

    const suggested = await Trade.aggregate([
      { $match: { trader: { $ne: address } } },
      { $group: { _id: '$trader', volume: { $sum: '$cost' } } },
      { $sort: { volume: -1 } },
      { $limit: limit },
      { $project: { address: '$_id', volume: 1 } },
    ]);

    const suggestedAddresses = suggested.map(s => s.address);
    const users = await User.find({ address: { $in: suggestedAddresses } });

    return NextResponse.json(users);
  } catch (error) {
    console.error('Error fetching suggested traders:', error);
    return NextResponse.json({ error: 'Failed to fetch suggestions' }, { status: 500 });
  }
}
