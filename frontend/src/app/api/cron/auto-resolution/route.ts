import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import Market from '@/lib/models/Market';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;
  
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await connectToDatabase();
    
    const now = Date.now();
    
    const expiredMarkets = await Market.find({
      isResolved: false,
      resolveTime: { $lte: now },
      $or: [
        { resolutionRequestedAt: { $exists: false } },
        { resolutionRequestedAt: null }
      ]
    }).limit(10);

    if (expiredMarkets.length === 0) {
      return NextResponse.json({
        status: 'ok',
        message: 'No expired markets found',
        timestamp: now,
      });
    }

    console.log(`[Cron] Found ${expiredMarkets.length} expired markets`);

    for (const market of expiredMarkets) {
      await Market.updateOne(
        { _id: market._id },
        { $set: { resolutionRequestedAt: now } }
      );
      
      console.log(`[Cron] Marked market ${market.marketId} for resolution`);
    }

    return NextResponse.json({
      status: 'ok',
      marketsProcessed: expiredMarkets.length,
      markets: expiredMarkets.map(m => m.marketId),
      timestamp: now,
    });
  } catch (error) {
    console.error('[Cron] Error:', error);
    return NextResponse.json(
      { error: 'Failed to process markets' },
      { status: 500 }
    );
  }
}
