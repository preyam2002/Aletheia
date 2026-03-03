import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import EventCursor from '@/lib/models/EventCursor';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;
  
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await connectToDatabase();
    
    const packageId = process.env.PACKAGE_ID;
    if (!packageId) {
      return NextResponse.json({
        status: 'skipped',
        reason: 'PACKAGE_ID not configured',
      });
    }

    const cursors = await EventCursor.find({}).sort({ lastProcessed: -1 }).limit(10);

    return NextResponse.json({
      status: 'ok',
      cursorsCount: cursors.length,
      timestamp: Date.now(),
    });
  } catch (error) {
    console.error('[Cron] Event indexer error:', error);
    return NextResponse.json(
      { error: 'Failed to process events' },
      { status: 500 }
    );
  }
}
