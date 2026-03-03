import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import Market from '@/lib/models/Market';

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');

    const query: Record<string, unknown> = {};
    if (status === 'active') {
      query.isResolved = false;
    } else if (status === 'resolved') {
      query.isResolved = true;
    }

    const markets = await Market.find(query).sort({ createdAt: -1 });
    return NextResponse.json(markets);
  } catch (error) {
    console.error('Error fetching marketplace:', error);
    return NextResponse.json({ error: 'Failed to fetch marketplace' }, { status: 500 });
  }
}
