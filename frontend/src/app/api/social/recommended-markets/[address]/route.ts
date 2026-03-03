import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import Market from '@/lib/models/Market';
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
    const limit = parseInt(searchParams.get('limit') || '6');

    const userTrades = await Trade.find({ trader: address }).limit(50);
    const marketIds = [...new Set(userTrades.map(t => t.marketId))];

    const userMarkets = await Market.find({ marketId: { $in: marketIds }, isResolved: false });
    const userCategories = [...new Set(userMarkets.map(m => m.category).filter(Boolean))];

    const recommended = await Market.find({
      isResolved: false,
      category: { $in: userCategories },
      marketId: { $nin: marketIds },
    })
      .sort({ createdAt: -1 })
      .limit(limit);

    return NextResponse.json(recommended);
  } catch (error) {
    console.error('Error fetching recommended markets:', error);
    return NextResponse.json({ error: 'Failed to fetch recommendations' }, { status: 500 });
  }
}
