import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import Market from '@/lib/models/Market';

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const path = request.nextUrl.pathname;

    if (path.includes('/discover/hot')) {
      const limit = parseInt(searchParams.get('limit') || '10');
      const category = searchParams.get('category');

      const query: Record<string, unknown> = { isResolved: false };
      if (category && category !== 'all') {
        query.category = category;
      }

      const markets = await Market.find(query)
        .sort({ totalVolume: -1, createdAt: -1 })
        .limit(limit);

      return NextResponse.json(markets);
    }

    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'Failed to fetch' }, { status: 500 });
  }
}
