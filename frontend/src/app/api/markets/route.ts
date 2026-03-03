import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import Market from '@/lib/models/Market';
import Trade from '@/lib/models/Trade';
import ProbabilitySnapshot from '@/lib/models/ProbabilitySnapshot';
import { EarlyResolution } from '@/lib/models/EarlyResolution';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category');

    const query: Record<string, unknown> = {};
    if (category && category !== 'all') {
      query.category = category;
    }

    const markets = await Market.find(query).sort({ createdAt: -1 });
    return NextResponse.json(markets);
  } catch {
    return NextResponse.json({ error: 'Failed to fetch markets' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    const body = await request.json();
    
    const market = new Market(body);
    await market.save();
    
    return NextResponse.json(market, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to create market' }, { status: 500 });
  }
}
