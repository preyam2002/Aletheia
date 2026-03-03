import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import Market from '@/lib/models/Market';
import { Resolution } from '@/lib/models/Resolution';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    const body = await request.json();

    const market = await Market.findOne({ marketId: body.marketId });
    if (!market) {
      return NextResponse.json({ error: 'Market not found' }, { status: 404 });
    }

    const resolution = new Resolution({
      marketId: body.marketId,
      outcome: body.outcome,
      resolver: body.resolver,
      txDigest: body.txDigest,
      resolvedAt: Date.now(),
    });

    await resolution.save();

    market.isResolved = true;
    market.outcome = body.outcome;
    await market.save();

    return NextResponse.json({ success: true, resolution }, { status: 201 });
  } catch (error) {
    console.error('Error proposing resolution:', error);
    return NextResponse.json({ error: 'Failed to propose resolution' }, { status: 500 });
  }
}
