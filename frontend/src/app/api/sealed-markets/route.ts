import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import Market from '@/lib/models/Market';

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();

    const markets = await Market.find({ sealEnabled: true }).sort({ createdAt: -1 });
    return NextResponse.json(markets);
  } catch (error) {
    console.error('Error fetching sealed markets:', error);
    return NextResponse.json({ error: 'Failed to fetch sealed markets' }, { status: 500 });
  }
}
