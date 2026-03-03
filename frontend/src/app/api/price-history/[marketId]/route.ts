import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { PriceHistory } from '@/lib/models/PriceHistory';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ marketId: string }> }
) {
  try {
    await connectToDatabase();
    const { marketId } = await params;
    const { searchParams } = new URL(request.url);
    const range = searchParams.get('range');
    const limit = parseInt(searchParams.get('limit') || '100');

    let startTime = 0;
    if (range === '24h') {
      startTime = Date.now() - 24 * 60 * 60 * 1000;
    } else if (range === '7d') {
      startTime = Date.now() - 7 * 24 * 60 * 60 * 1000;
    } else if (range === '30d') {
      startTime = Date.now() - 30 * 24 * 60 * 60 * 1000;
    }

    const query: Record<string, unknown> = { marketId };
    if (startTime > 0) {
      query.timestamp = { $gte: startTime };
    }

    const history = await PriceHistory.find(query)
      .sort({ timestamp: -1 })
      .limit(limit);

    return NextResponse.json(history);
  } catch (error) {
    console.error('Error fetching price history:', error);
    return NextResponse.json({ error: 'Failed to fetch price history' }, { status: 500 });
  }
}
