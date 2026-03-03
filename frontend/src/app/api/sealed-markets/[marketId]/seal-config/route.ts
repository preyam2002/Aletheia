import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import Market from '@/lib/models/Market';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ marketId: string }> }
) {
  try {
    await connectToDatabase();
    const { marketId } = await params;

    const market = await Market.findOne({ marketId });
    if (!market) {
      return NextResponse.json({ error: 'Market not found' }, { status: 404 });
    }

    return NextResponse.json({
      keyServers: market.keyServers || [],
      publicKeys: market.publicKeys || [],
      sealThreshold: market.sealThreshold || 2,
    });
  } catch (error) {
    console.error('Error fetching seal config:', error);
    return NextResponse.json({ error: 'Failed to fetch config' }, { status: 500 });
  }
}
