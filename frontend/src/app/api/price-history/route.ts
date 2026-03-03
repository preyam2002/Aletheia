import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { PriceHistory } from '@/lib/models/PriceHistory';

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const marketId = searchParams.get('marketId');
    const limit = parseInt(searchParams.get('limit') || '100');

    const query = marketId ? { marketId } : {};
    const history = await PriceHistory.find(query).sort({ timestamp: -1 }).limit(limit);

    return NextResponse.json(history);
  } catch (error) {
    console.error('Error fetching price history:', error);
    return NextResponse.json({ error: 'Failed to fetch price history' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    const body = await request.json();

    const priceHistory = new PriceHistory(body);
    await priceHistory.save();

    return NextResponse.json(priceHistory, { status: 201 });
  } catch (error) {
    console.error('Error creating price history:', error);
    return NextResponse.json({ error: 'Failed to create price history' }, { status: 500 });
  }
}
